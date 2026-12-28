import { describe, expect, it } from 'vitest'
import { campusAudience } from '../src/model/campusAudience'

// Nov 30, Cyn: imported calendars showed staff-only and far-away events. Real listing shapes from SCU's feeds.
const verdict = (title: string, hostName: string, location: string) => campusAudience({ title, hostName, location })

describe('which imported listings belong in a campus app for students', () => {
  it('keeps ordinary campus events, named places or not', () => {
    expect(verdict('Nourish Nights', 'SCU Sustainability', 'The Forge Garden')).toEqual({ keep: true })
    expect(verdict("Men's Basketball vs Gonzaga", 'Bronco Athletics', 'Leavey Event Center')).toEqual({ keep: true })
    expect(verdict('Resume Workshop', 'Career Center', 'Room 207')).toEqual({ keep: true })
    expect(verdict('Tree Lighting', 'Campus Ministry', 'Benson Center, 500 El Camino Real, Santa Clara, CA 95053')).toEqual({ keep: true })
  })

  it('sets aside staff-only sessions, unless students are named', () => {
    expect(verdict('New Employee Welcome', 'Human Resources', 'Varsi Hall')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('Faculty Senate Meeting', 'Office of the Provost', 'Locatelli Activity Center')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('Open Enrollment Q&A', 'Benefits', 'Lucas Hall')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('Holiday Party for Students, Faculty and Staff', 'ASG', 'Benson Center')).toEqual({ keep: true })
  })

  it('sets aside alumni gatherings, unless students are named', () => {
    expect(verdict('Santa Cruz Chapter Dinner', 'Alumni Association', 'Shadowbrook, Capitola, CA 95010')).toEqual({ keep: false, reason: 'alumni' })
    expect(verdict('Class of 2016 Reunion', 'Advancement', 'Adobe Lodge')).toEqual({ keep: false, reason: 'alumni' })
    expect(verdict('Alumni Career Panel for Students', 'Alumni Association', 'Lucas Hall')).toEqual({ keep: true })
  })

  it('sets aside events in other cities and online ones', () => {
    expect(verdict('Volunteer Shift', 'Ignatian Center', 'Second Harvest, 750 Curtner Ave, San Jose, CA 95125')).toEqual({ keep: false, reason: 'off-campus' })
    expect(verdict('Admitted Students Reception', 'Admission', 'The Ritz, Los Angeles')).toEqual({ keep: false, reason: 'off-campus' })
    expect(verdict('Resume Clinic', 'Career Center', 'Virtual')).toEqual({ keep: false, reason: 'off-campus' })
    expect(verdict('Coffee Social', 'OML', '1234 Main St, 94086')).toEqual({ keep: false, reason: 'off-campus' })
    // Away games in the athletics feed name a California city.
    expect(verdict("Men's Tennis vs Pacific", 'Bronco Athletics', 'Stockton, Calif.')).toEqual({ keep: false, reason: 'off-campus' })
    expect(verdict("Men's Basketball vs Towson", 'Bronco Athletics', 'Santa Clara, Calif., Leavey Center')).toEqual({ keep: true })
  })

  it('sets aside whole SCU groups that post only for staff, and applicant sessions (checked on the live feed, Nov 30)', () => {
    expect(verdict('IN-PERSON ONLY: Science Fiction and the Issue of Race', 'Osher', 'Guadalupe Hall Room 150/151')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('UCC Fall QTR Meeting', 'Governance', 'Provost conference room, Walsh')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('Ethics Certificate Training for SCU Staff', 'Markkula Center for Applied Ethics', 'Lucas, 106')).toEqual({ keep: false, reason: 'staff-only' })
    expect(verdict('Ethics Certificate Training for SCU Students', 'Markkula Center for Applied Ethics', 'Vari Hall, Room 134')).toEqual({ keep: true })
    expect(verdict('Reading Room Open', 'Archives &amp; Special Collections', 'Learning Commons')).toEqual({ keep: false, reason: 'opening-hours' })
    expect(verdict('International Student Peer Advisor Hours', 'Global Engagement', 'Varsi Hall, Global Engagement Office')).toEqual({ keep: false, reason: 'opening-hours' })
    expect(verdict('Christmas Tree Decorations', 'Global Engagement', 'Varsi Hall, Global Engagement Office')).toEqual({ keep: true })
    expect(verdict('SCU Night at the Warriors Pregame Mixer', 'Alumni Association', 'Harmonic Brewing (Thrive City)')).toEqual({ keep: false, reason: 'alumni' })
    expect(verdict('MBA, EMBA & MS Programs Information Session', 'Graduate Business', 'Lucas Hall, Leavey School of Business')).toEqual({ keep: false, reason: 'applicants' })
    expect(verdict('Accounting Information Night', 'Accounting', 'Locatelli Center')).toEqual({ keep: true })
  })

  it('sets aside listings with no place yet', () => {
    for (const place of ['TBD', 'tba', 'Location TBD', 'Various locations', '  ']) {
      expect(verdict('New Student Mixer', 'CSI', place)).toEqual({ keep: false, reason: 'no-place' })
    }
  })

  it('recognizes drop-in advising with either spelling and keeps other drop-ins', () => {
    for (const title of ['4+1 Program Drop in Advising', '4+1 Program Drop-in Advising']) {
      expect(verdict(title, 'Graduate Business', 'Lucas Hall')).toEqual({ keep: false, reason: 'opening-hours' })
    }
    expect(verdict('Drop in for lunch', 'Peer Advising', 'Lucas Hall')).toEqual({ keep: true })
    expect(verdict('Peer Advising Workshop', 'Career Center', 'Lucas Hall')).toEqual({ keep: true })
  })
})
