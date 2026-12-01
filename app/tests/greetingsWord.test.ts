import { describe, expect, it } from 'vitest'
import { venueWord } from '../src/controller/postcardPlace'

// Dec 1, Cyn: imported Forge Garden events said "Greetings from Sherman" and "Greetings from Santa": the postcard
// took the first word of a street address. It names the place, and says CAMPUS when only an address is given.
describe('the postcard names the place, never a word of the address', () => {
  it('knows a campus place by its street address', () => {
    expect(venueWord('1051 Sherman St, Santa Clara, CA 95050, USA')).toBe('FORGE')
  })
  it('says CAMPUS for the university street address alone', () => {
    expect(venueWord('Santa Clara University, 500 El Camino Real, Santa Clara, CA 95053, USA')).toBe('CAMPUS')
  })
  it('keeps naming buildings as before', () => {
    expect(venueWord('Williman Room, Benson Memorial Center')).toBe('BENSON')
    expect(venueWord('The Forge Garden')).toBe('FORGE')
    expect(venueWord('DISC - SCDI 2306')).toBe('SCDI')
    expect(venueWord('Guadalupe Hall Room 155')).toBe('GUADALUPE')
    expect(venueWord('Lucas Hall, 738 Franklin St, Santa Clara, CA 95050, USA')).toBe('LUCAS')
  })
})
