// CONTROLLER: the one word on an event's "Greetings from" postcard (view/Greetings.tsx). It names the
// building or campus place the event is in, read with the campus map's own place names, and never a word
// of a postal address.
import { placeLabelFor } from '../model/walkEstimate'

// Campus buildings by name, so the postcard names the building and not the first word of the venue
// ("Williman Room, Benson Memorial Center" is Benson; "Meet at the North Garage" is the garage).
const BUILDINGS: [RegExp, string][] = [
  [/\bbenson\b/i, 'BENSON'], [/\bdowd\b/i, 'DOWD'], [/\bmalley\b/i, 'MALLEY'], [/\bscdi\b|sobrato campus/i, 'SCDI'],
  [/\bnobili\b/i, 'NOBILI'], [/\blucas\b/i, 'LUCAS'], [/\bkenna\b/i, 'KENNA'], [/\blocatelli\b/i, 'LOCATELLI'],
  [/\bdaly\b/i, 'DALY'], [/\bswig\b/i, 'SWIG'], [/music and dance/i, 'MUSIC'], [/\bleavey\b/i, 'LEAVEY'],
  [/\bbannan\b/i, 'BANNAN'], [/\bgraham\b/i, 'GRAHAM'], [/\bvari\b/i, 'VARI'], [/o'?connor/i, "O'CONNOR"],
  [/forge garden/i, 'FORGE'], [/\bkennedy\b/i, 'KENNEDY'], [/palm drive/i, 'PALM DRIVE'], [/\bgarage\b/i, 'GARAGE'],
]
const FILLER = /\b(meet|at|the|in|on|near|outside|by|front|of|for|and|hall|building|center|centre|room|lawn|patio|lounge|lobby|floor|2nd|\d+\w*)\b/gi

// Parts of a postal address, never a place name: "Santa Clara University", "500 El Camino Real", "Santa Clara",
// "CA 95050", "USA" (Dec 1, Cyn: imported Forge Garden events read "Greetings from Sherman" and "from Santa").
const ADDRESS_PART = /^(?:santa clara university|santa clara|\d+\s.*|(?:ca|calif\.?|california)(?:\s+\d{5})?|\d{5}|usa|united states)$/i

function wordOf(name: string): string {
  const w = name.replace(FILLER, ' ').trim().split(/\s+/)
  return (w.find(x => x.length >= 3) ?? w[0] ?? 'CAMPUS').toUpperCase().slice(0, 10)
}

export function venueWord(location: string): string {
  const known = BUILDINGS.find(([re]) => re.test(location))
  if (known) return known[1]
  // A place the campus map knows, also by its street address ("1051 Sherman St" is the Forge Garden).
  const label = placeLabelFor(location)
  if (label) return BUILDINGS.find(([re]) => re.test(label))?.[1] ?? wordOf(label)
  const name = location.split(/[,·]/).map(part => part.trim()).find(part => part && !ADDRESS_PART.test(part))
  return name ? wordOf(name) : 'CAMPUS'
}

