import { describe, expect, it } from 'vitest'
import { listingTags } from '../src/model/listingTags'

// Nov 30, Cyn: imported events should carry free food, guest speaker, off campus and RSVP when they should.
// Only what the listing itself states sets a tag; a lone word never does.
const tags = (over: Partial<Parameters<typeof listingTags>[0]>) => listingTags({ title: 'Event', text: '', location: 'Benson Center', ...over })

describe('tags an imported listing states about itself', () => {
  it('free food only from an explicit phrase, and never when the event costs money', () => {
    expect(tags({ text: 'Join us for games. Pizza will be provided!' })).toEqual(['free-food'])
    expect(tags({ title: 'Cocoa and Cram', text: 'Free snacks and hot cocoa during finals.' })).toEqual(['free-food'])
    expect(tags({ title: 'Alumni Dinner', text: 'Dinner will be served.', cost: '$45' })).toEqual([])
    expect(tags({ title: 'Food Bank Shift', text: 'Help sort food for families.' })).toEqual([])
    expect(tags({ text: 'Lunch provided.', cost: 'Free' })).toEqual(['free-food'])
  })

  it('guest speaker from SCU event types or a clear phrase', () => {
    expect(tags({ eventTypes: [' Open to the Public', 'Lecture'] })).toEqual(['guest-speaker'])
    expect(tags({ title: 'Getting to the Root: a talk by Fr. Smith' })).toEqual(['guest-speaker'])
    expect(tags({ title: 'Choir rehearsal', text: 'Speak with the director after.' })).toEqual([])
  })

  it('RSVP from the registration flag or a registration phrase', () => {
    expect(tags({ hasRegistration: true })).toEqual(['registration'])
    expect(tags({ text: 'Space is limited, please RSVP by Friday.' })).toEqual(['registration'])
    expect(tags({ text: 'Registration required: scu.edu/form' })).toEqual(['registration'])
    expect(tags({ text: 'Everyone is welcome to drop in.' })).toEqual([])
  })

  it('off campus for a street address near campus the campus map does not know', () => {
    expect(tags({ location: 'St. Clare Parish Hall, 941 Lexington St' })).toEqual(['off-campus'])
    expect(tags({ location: 'Benson Center, 500 El Camino Real' })).toEqual([])
    expect(tags({ location: 'Room 207' })).toEqual([])
  })

  it('several tags together come in the filter order', () => {
    expect(tags({ text: 'A panel discussion with alumni. Light refreshments. Please register online.' }))
      .toEqual(['free-food', 'guest-speaker', 'registration'])
  })
})
