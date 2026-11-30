import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { suggestedEventCategory, type EventCategory } from '../src/model/eventCategories'

type Row = [title: string, hostName: string, location: string, description: string, acceptable: EventCategory[], previous: EventCategory]
// Development benchmark, transcribed from the earlier exploratory SCU listing
// sample. Descriptions may be summaries; missing source fields are empty.
// Labels are reviewer judgments, not organizer metadata. Previous outputs are
// from the PR #125 exploratory run (ca7f5e0c); this is not a holdout dataset.
const cases: Row[] = [
  ['The Four (Revisited): Judy Chicago, Lynda Benglis, Miriam Schapiro, Bonnie Sherk (1973/2026)', '', 'de Saisset Museum', 'An exhibition examining original artworks and archival materials', ['arts'], 'arts'],
  ['Parallel Visions', '', 'Edward M. Dowd Art and Art History Building', '', ['arts'], 'arts'],
  ['Indigenous People’s Day 2026', '', 'Recital Hall, Music and Dance Building', 'Gathering Together at Dawn with the Muwekma Ohlone Tribe', ['other'], 'arts'],
  ['Santa Clara University Men’s Water Polo vs San Jose State', '', 'Sullivan Aquatic Center', 'Bronco water polo match', ['sports'], 'sports'],
  ['Santa Clara University Men’s Soccer vs Denver - Senior Night', '', 'Stevens Stadium', '', ['sports'], 'sports'],
  ['Weekday Noon Mass', '', 'Mission Santa Clara de Asis', '', ['other'], 'other'],
  ['“Straniera dappertutto” - Fausta Cialente in Translation', '', 'KENNA 109', 'Guest lecture on translating Italian literature', ['learning'], 'learning'],
  ['Noon Day Zen', 'Ignatian Center', 'Multifaith Sanctuary, St. Joseph Hall', '', ['wellness', 'other'], 'other'],
  ['Evening Zen', 'Center for Spirituality and Faith', 'Multifaith Sanctuary, St. Joseph Hall', '', ['wellness', 'other'], 'other'],
  ['Forge Volunteer Hours', 'Center for Sustainability', 'The Forge Garden', 'Drop in to help garden', ['service'], 'service'],
  ['Glean Team', 'Center for Sustainability', 'The Forge Garden', 'Harvest campus fruit for distribution to the community', ['service'], 'service'],
  ['Can I Compost This? How to Sort Your Organics', 'Center for Sustainability', 'The Forge Garden', 'Workshop about sorting organics', ['service', 'learning'], 'learning'],
  ['Fall Jazz Band & Combos Festival', 'SCU Presents Performing Arts Center', 'Music Recital Hall', '', ['arts'], 'arts'],
  ['Vinyasa Flow All Levels with Revi', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Yoga poses for strength and flexibility', ['wellness'], 'wellness'],
  ['All Levels Energizing Flow with Nadia', 'Campus Recreation', 'Malley Center Multi-Purpose Room', '', ['wellness', 'other'], 'other'],
  ['Lift and Flow with Nadia', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Half resistance training using weights, half yoga', ['sports', 'wellness'], 'wellness'],
  ['Core and Cardio Circuit with Nadia', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Core exercises and cardio moves', ['sports'], 'other'],
  ['Pump Strength with Jerrica', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Full body strength and conditioning workout', ['sports'], 'sports'],
  ['Zumba with Ananya', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Fitness program combining dance and aerobic movements with music', ['sports', 'wellness'], 'sports'],
  ['Restorative Yoga with Isabella', 'Campus Recreation', 'Malley Center Multi-Purpose Room', 'Gentle yoga and passive stretches', ['wellness'], 'wellness'],
  ['No Tricks, Just Treats', 'Graduate Engineering Programs', 'Heafey 225', 'Study break to pick up a treat and connect with staff', ['social'], 'learning'],
  ['Research and Brew', '', 'St. Clare Room, The Learning Commons and Library', 'Research showcase and lightning talks with refreshments', ['learning'], 'learning'],
  ['AI Kitchen: AI For Family Activity Planning', '', 'Benson CA Mission Room', 'Presentation about an AI activity planner and scheduling conflicts', ['learning'], 'other'],
  ['Powering Your Career: Tesla Megapack', '', 'Benson CA Mission Room', 'Meet hiring managers and recruiters and get a resume review; light snacks', ['other'], 'social'],
  ['AWS X A10 Hackathon', 'ACM', 'Heafey Hall', 'AI hackathon with free food and industry mentors', ['learning'], 'learning'],
  ['SCU Night w/ Golden State Warriors', '', 'Chase Center', 'Golden State Warriors vs the Utah Jazz', ['sports'], 'arts'],
  ['AI Kitchen: Beyond the Prompt - Getting Real Work Done with AI Agents', '', 'Benson CA Mission Room', 'Practice deciding what to delegate to an AI assistant', ['learning'], 'other'],
  ['Bronco Ventures Idea Lab', 'Bronco Ventures', 'SCDI 2302', 'Hands-on design thinking workshop, lunch provided', ['learning'], 'other'],
  ['WAVE High Performance Computing Center Workshop', '', '', 'Workshop on SLURM and compute resources', ['learning'], 'learning'],
  ['STEM Career Fair', 'Career Center and School of Engineering', 'SCDI Courtyard', 'Meet employers and discover internship and full-time roles', ['other'], 'learning'],
  ['How to Get Published with IEEE', '', 'Learning Commons 129', 'Presentation by an IEEE publishing representative; free lunch for attendees', ['learning'], 'social'],
  ['BCG Launch 2027', 'Career Center', '', '', ['other'], 'other'],
  ['Coffee and Donuts', 'Center for Spirituality & Faith', 'Benson Memorial Center', 'Sweet treats and conversation', ['social'], 'social'],
  ['Fall One Act Festival 2026', 'Department of Theatre and Dance', 'Fess Parker Studio Theatre', '', ['arts'], 'arts'],
]

function metrics(predictions: EventCategory[]) {
  return {
    correct: cases.filter((row, i) => row[4].includes(predictions[i])).length,
    wrongSpecific: cases.filter((row, i) => predictions[i] !== 'other' && !row[4].includes(predictions[i])).length,
    missedSpecific: cases.filter((row, i) => predictions[i] === 'other' && !row[4].includes('other')).length,
    other: predictions.filter(category => category === 'other').length,
  }
}

describe('exploratory category quality (aggregate, not exact label per event)', () => {
  it('does not regress against the frozen development baseline', () => {
    const before = metrics(cases.map(row => row[5]))
    const predictions = cases.map(([title, hostName, location, description]) =>
      suggestedEventCategory({ title, hostName, location, description }))
    const after = metrics(predictions)
    console.info('Category quality development benchmark', { total: cases.length, before, after,
      mismatches: cases.flatMap((row, i) => row[4].includes(predictions[i]) ? [] :
        [{ title: row[0], acceptable: row[4], predicted: predictions[i] }]) })
    // Aggregate floors protect quality while allowing tradeoffs and mistakes
    // on individual rows. Other is a valid result when explicitly acceptable.
    expect(after.correct).toBeGreaterThanOrEqual(before.correct)
    expect(after.wrongSpecific).toBeLessThanOrEqual(before.wrongSpecific)
    expect(after.missedSpecific).toBeLessThanOrEqual(before.missedSpecific)
  })
})

// Source-linked development samples: aggregate thresholds, never exact event-label assertions.
const sampleFloors = [
  {
    "file": "event-category-new-sample.json",
    "n": 52,
    "correct": 49,
    "wrongSpecific": 1,
    "missedSpecific": 1
  },
  {
    "file": "event-category-fresh-sample-2.json",
    "n": 49,
    "correct": 46,
    "wrongSpecific": 1,
    "missedSpecific": 1
  },
  {
    "file": "event-category-fresh-sample-3.json",
    "n": 22,
    "correct": 20,
    "wrongSpecific": 1,
    "missedSpecific": 1
  },
  {
    "file": "event-category-fresh-sample-4.json",
    "n": 19,
    "correct": 18,
    "wrongSpecific": 1,
    "missedSpecific": 1
  },
  {
    "file": "event-category-fresh-sample-5.json",
    "n": 21,
    "correct": 19,
    "wrongSpecific": 1,
    "missedSpecific": 1
  }
]

describe('source-linked category quality floors', () => {
  it.each(sampleFloors)('preserves aggregate quality on $file', floor => {
    const { records } = JSON.parse(readFileSync(new URL('../../docs/evidence/' + floor.file, import.meta.url), 'utf8')) as {
      records: { title: string; hostName: string; location: string; description: string; acceptable: EventCategory[] }[]
    }
    expect(records).toHaveLength(floor.n)
    const results = records.map(row => ({ row, predicted: suggestedEventCategory(row) }))
    const correct = results.filter(({ row, predicted }) => row.acceptable.includes(predicted)).length
    const wrongSpecific = results.filter(({ row, predicted }) => predicted !== 'other' && !row.acceptable.includes(predicted)).length
    const missedSpecific = results.filter(({ row, predicted }) => predicted === 'other' && !row.acceptable.includes('other')).length
    console.info('Category sample', floor.file, { correct, wrongSpecific, missedSpecific, mismatches: results.filter(({ row, predicted }) => !row.acceptable.includes(predicted)).map(({ row, predicted }) => ({ title: row.title, acceptable: row.acceptable, predicted })) })
    expect(correct).toBeGreaterThanOrEqual(floor.correct)
    expect(wrongSpecific).toBeLessThanOrEqual(floor.wrongSpecific)
    expect(missedSpecific).toBeLessThanOrEqual(floor.missedSpecific)
  })
})

// The measured reference is 162/163 correct, 0 wrong-specific and 1 missed.
// The CI tolerance is explicit: at most three fewer correct (about two points),
// two more misleading labels, and three more misses. The review comparison
// still reports any decrease against the frozen reference. Do not ratchet the
// CI threshold to 100% on a development dataset.
it('preserves combined source-linked benchmark quality', () => {
  const records = sampleFloors.flatMap(floor => (JSON.parse(readFileSync(new URL('../../docs/evidence/' + floor.file, import.meta.url), 'utf8')) as { records: { title: string; hostName: string; location: string; description: string; acceptable: EventCategory[] }[] }).records)
  const results = records.map(row => ({ row, predicted: suggestedEventCategory(row) }))
  expect(results.filter(({ row, predicted }) => row.acceptable.includes(predicted)).length).toBeGreaterThanOrEqual(159)
  expect(results.filter(({ row, predicted }) => predicted !== 'other' && !row.acceptable.includes(predicted)).length).toBeLessThanOrEqual(2)
  expect(results.filter(({ row, predicted }) => predicted === 'other' && !row.acceptable.includes('other')).length).toBeLessThanOrEqual(4)
})
