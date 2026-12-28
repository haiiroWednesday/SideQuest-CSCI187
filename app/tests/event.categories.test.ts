import { describe, expect, it } from 'vitest'
import {
  EVENT_CATEGORIES, suggestedEventCategory, isEventCategorySelection, categoryLabel,
} from '../src/model/eventCategories'

describe('conservative event category suggestions', () => {
  it('uses the event title before an ambiguous organizing club name', () => {
    expect(suggestedEventCategory({ title: 'Poetry reading', hostName: 'Engineering Club' })).toBe('arts')
    expect(suggestedEventCategory({ title: 'Robotics seminar', hostName: 'Music Society' })).toBe('learning')
    expect(suggestedEventCategory({ title: 'Volunteer campus clean-up', hostName: 'Art Society' })).toBe('service')
  })
  it('covers the broad groups without fabricating a category for unknown data', () => {
    expect(suggestedEventCategory({ title: 'Intramural basketball', hostName: 'Athletics' })).toBe('sports')
    expect(suggestedEventCategory({ title: 'Coffee social', hostName: 'Student Life' })).toBe('social')
    expect(suggestedEventCategory({ title: 'Mindfulness meditation', hostName: 'Campus Center' })).toBe('wellness')
    expect(suggestedEventCategory({ title: 'Guest gathering', hostName: 'Some organizer' })).toBe('other')
    expect(suggestedEventCategory({ title: '読書会', hostName: '学生会' })).toBe('other')
  })
  it('exposes stable category IDs and rejects unsupported filter values', () => {
    expect(EVENT_CATEGORIES.map(category => category.id)).toEqual([
      'arts', 'sports', 'learning', 'service', 'social', 'wellness', 'faith', 'other',
    ])
    expect(isEventCategorySelection('all')).toBe(true)
    expect(isEventCategorySelection('arts')).toBe(true)
    expect(isEventCategorySelection('concert')).toBe(false)
    expect(categoryLabel('arts')).toBe('Arts & performance')
  })
})

describe('event category context', () => {
  it('uses an explicit Campus Recreation group fitness description for an otherwise unclear class', () => {
    const session = {
      title: 'Morning Circuit', hostName: 'Campus Recreation', location: 'Malley Center, Multipurpose Room',
      description: 'Free group fitness class. No sign-up needed. Room for 30.',
    }
    expect(suggestedEventCategory(session)).toBe('sports')
    expect(suggestedEventCategory({ ...session, title: 'Power Yoga' })).toBe('wellness')
    expect(suggestedEventCategory({ ...session, description: 'Room for 30.' })).toBe('other')
    expect(suggestedEventCategory({ ...session, description: 'Planning a free group fitness class.' })).toBe('other')
    expect(suggestedEventCategory({ ...session, hostName: 'Student Council' })).toBe('other')
  })

  it.each([
    ['The Four (Revisited)', 'de Saisset Museum', 'arts'],
    ['Festival of Lights', 'Louis B. Mayer Theatre', 'arts'],
    ['Fall One Act Festival', 'Fess Parker Studio Theatre', 'arts'],
    ['An Evening Under the Stars', 'Ricard Memorial Observatory', 'learning'],
    ['The Final Countdown', 'Stevens Stadium, Buck Shaw Field', 'sports'],
    ['Nourish Nights', 'The Forge Garden', 'service'],
    ['Healing Together', 'Cowell Center', 'wellness'],
  ] as const)('uses a specialized venue for %s', (title, location, expected) => {
    expect(suggestedEventCategory({ title, hostName: '', location })).toBe(expected)
  })

  it.each(['Benson Memorial Center', 'SCDI', 'Learning Commons and Library', 'Malley', 'Unknown venue', 'Fitness Road', 'Graduation Plaza', 'Tennis Road'])('does not infer a category from %s alone', location => {
    expect(suggestedEventCategory({ title: 'Open house', hostName: '', location })).toBe('other')
  })

  it('prioritizes the activity over the place or organizer', () => {
    expect(suggestedEventCategory({ title: 'Coffee social', hostName: 'Engineering Club', location: 'Mayer Theatre' })).toBe('social')
    expect(suggestedEventCategory({ title: 'No Tricks, Just Treats', hostName: 'Engineering Club', description: 'Join us for snacks and conversation.', location: 'SCDI' })).toBe('social')
    expect(suggestedEventCategory({ title: 'Mindfulness Workshop', hostName: '', description: 'Practice guided meditation.' })).toBe('wellness')
  })

  it('abstains when venue and organizer disagree or multiple venues disagree', () => {
    expect(suggestedEventCategory({ title: 'Open house', hostName: 'Engineering Club', location: 'Mayer Theatre' })).toBe('other')
    expect(suggestedEventCategory({ title: 'Open house', hostName: '', location: 'Mayer Theatre and Stevens Stadium' })).toBe('other')
  })

  it('does not classify from a source URL, and handles legacy null fields', () => {
    expect(suggestedEventCategory({ title: 'Open house', hostName: '', description: 'Join us.\nSource: https://events.scu.edu/event/123-art', location: null })).toBe('other')
    expect(suggestedEventCategory({ title: 'Open house', hostName: '', description: null, location: null })).toBe('other')
  })

  it.each([
    ['Water Polo vs Iona', 'sports'],
    ['Vinyasa Flow All Levels', 'wellness'],
    ['Pump Strength with Jerrica', 'sports'],
    ['Zumba with Ananya', 'sports'],
  ] as const)('recognizes activity vocabulary in %s', (title, expected) => {
    expect(suggestedEventCategory({ title, hostName: '' })).toBe(expected)
  })
})

describe('category correctness boundaries', () => {
  it('does not use incidental refreshments as the main activity', () => {
    expect(suggestedEventCategory({ title: 'An introduction', hostName: '', description: 'A research presentation. Free lunch for attendees.' })).toBe('learning')
    expect(suggestedEventCategory({ title: 'Open evening', hostName: '', description: 'Meet hiring managers and recruiters. Snacks provided.', location: 'Mayer Theatre' })).toBe('other')
    expect(suggestedEventCategory({ title: 'Pizza night', hostName: 'Engineering Club', location: 'Mayer Theatre' })).toBe('social')
  })
  it('distinguishes names and technical phrases from artistic activities', () => {
    expect(suggestedEventCategory({ title: 'High performance computing workshop', hostName: '' })).toBe('learning')
    expect(suggestedEventCategory({ title: 'Game night', hostName: '', description: 'Utah Jazz vs Golden State Warriors' })).toBe('social')
    expect(suggestedEventCategory({ title: 'Away game', hostName: '', description: 'Utah Jazz vs Golden State Warriors' })).toBe('sports')
    expect(suggestedEventCategory({ title: 'Jazz recital', hostName: '' })).toBe('arts')
  })
  it('does not turn explicit career or cultural purposes into venue guesses', () => {
    expect(suggestedEventCategory({ title: 'STEM Career Fair', hostName: 'Engineering Club', location: 'SCDI' })).toBe('other')
    expect(suggestedEventCategory({ title: 'Indigenous People’s Day', hostName: '', location: 'Music and Dance' })).toBe('other')
  })
  it('preserves service purpose even when the event format is a workshop', () => {
    expect(suggestedEventCategory({ title: 'Composting workshop', hostName: 'Center for Sustainability', location: 'Forge Garden' })).toBe('service')
    expect(suggestedEventCategory({ title: 'Food pantry shift', hostName: '', description: 'Lunch provided.' })).toBe('service')
  })
})

describe('purpose-aware context', () => {
  it('uses career context for employer coffee chats but preserves ordinary social gatherings', () => {
    expect(suggestedEventCategory({ title: 'Employer Coffee Chat', hostName: 'Career Center', description: 'Meet company staff.' })).toBe('other')
    expect(suggestedEventCategory({ title: 'Coffee Chat', hostName: 'Residence Hall Council' })).toBe('social')
    expect(suggestedEventCategory({ title: 'AI research seminar', hostName: 'Career Center' })).toBe('learning')
  })
  it('distinguishes worship from scientific mass and social activities from background music', () => {
    expect(suggestedEventCategory({ title: 'The Red Mass', hostName: '', description: 'Award presentation.' })).toBe('faith')
    expect(suggestedEventCategory({ title: 'Physics: mass of a particle', hostName: '' })).toBe('learning')
    expect(suggestedEventCategory({ title: 'Community BBQ', hostName: '', description: 'Live music and games.' })).toBe('social')
  })
})

it('recognizes explicit event formats despite organizer or venue context', () => {
  expect(suggestedEventCategory({ title: 'Engineering Alumni Reception', hostName: 'Engineering Department', location: 'SCDI' })).toBe('social')
  expect(suggestedEventCategory({ title: 'Reunion Mass', hostName: '', description: 'Religious service with music.' })).toBe('faith')
  expect(suggestedEventCategory({ title: 'Professional Headshots', hostName: 'Engineering Department' })).toBe('other')
})

describe('faith and other activity boundaries', () => {
  it('recognizes worship and observance across traditions', () => {
    expect(suggestedEventCategory({ title: 'Misa en Español', hostName: '', description: 'Food afterwards.' })).toBe('faith')
    expect(suggestedEventCategory({ title: 'Iftar meal', hostName: 'Muslim Student Association' })).toBe('faith')
    expect(suggestedEventCategory({ title: 'Langar', hostName: 'Sikh Student Association' })).toBe('faith')
    expect(suggestedEventCategory({ title: 'Shabbat Dinner', hostName: 'Jewish Student Union' })).toBe('faith')
  })
  it('does not infer faith just from a religious location or organizer', () => {
    expect(suggestedEventCategory({ title: 'Choir concert', hostName: '', location: 'Mission Church' })).toBe('arts')
    expect(suggestedEventCategory({ title: 'Coffee and Donuts', hostName: 'Center for Spirituality and Faith' })).toBe('social')
    expect(suggestedEventCategory({ title: 'Stress relief meditation', hostName: '' })).toBe('wellness')
  })
})
