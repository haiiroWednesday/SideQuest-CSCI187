import { useEffect, useState } from 'react'
// DEMO ENTRY (not the shipped app): the real App on a browser-local catalog,
// seeded with a sample week so My Schedule has something to show.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { BusyRange } from './controller/personalClient'
import App from './App'
import { LOCAL_CATALOG_KEY, createBrowserEventTable } from './model/browserEventTable'
import { createEventCatalog } from './model/eventCatalog'
import { PLANNED_IDS_KEY } from './model/schedule'
import { todayLocalISO } from './model/events'
import { DISCOVER_LAYOUT_KEY } from './controller/viewPreferences'
import { POSTED_IDS_KEY } from './controller/myPosts'
import { browserCatalogStorage } from './controller/postEvent'
import './style.css'
import { registerEventPhotos } from './controller/eventPhotos'
import guitarUrl from './demo-photos/guitar.webp'
import climbUrl from './demo-photos/climb.webp'
import nightSkyUrl from './demo-photos/nightsky.webp'
import marketUrl from './demo-photos/market.webp'
import gardenUrl from './demo-photos/garden.webp'
import citrusUrl from './demo-photos/citrus.webp'
import './view/look/fonts'
import { LookPanel, applyLook } from './view/look/LookPanel'
import { readLook } from './controller/lookPreferences'

// Six sample events carry a real photo, so the review build shows tickets with photos next to tickets
// with the drawn "Greetings from" card (Cyn, Nov 26). Sources: demo-photos/README.md.
registerEventPhotos({
  'Open Mic Night': { src: guitarUrl, alt: 'The head of a guitar, close up', shape: 'wide' },
  'Climbing Club Intro': { src: climbUrl, alt: 'A climber on a rock face under a night sky', shape: 'flyer' },
  'Stargazing at Ricard': { src: nightSkyUrl, alt: 'A crescent moon over a city at dusk', shape: 'wide' },
  'Night market tasting': { src: marketUrl, alt: 'Cherries and lemons piled together', shape: 'wide' },
  'Garden shift': { src: gardenUrl, alt: 'Purple lupines in a meadow', shape: 'wide' },
  'Brunch club': { src: citrusUrl, alt: 'A basket of oranges and limes on a checked cloth', shape: 'square' },
})

const SEED_KEY = 'sidequest.demo-seed.v7'
const uid = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return todayLocalISO(d) }
type Row = [number, string, string, string, string, string, boolean]
// [day offset, start, end, title, host, location, planned]
const ROWS: Row[] = [
  [0, '09:00', '09:15', 'Club fair sign-up', 'ASG', 'Benson lawn', true],
  [0, '10:00', '12:00', 'Study Jam', 'Learning Commons', 'Library, 2nd floor', true],
  [0, '10:00', '11:00', 'Ceramics Workshop', 'Ceramics Club', 'Dowd 104', true],
  [0, '10:30', '11:30', 'Poetry Reading', 'Poetry Club', 'Library', true],
  [0, '13:00', '17:00', 'Bronco Hackathon', 'ACM', 'SCDI 1308', true],
  [0, '13:30', '14:30', 'Climbing Club Intro', 'Climbing Club', 'Malley Center', true],
  [0, '15:00', '16:00', 'Choir Open Rehearsal', 'Chamber Singers', 'Music and Dance Building', true],
  [0, '17:00', '18:00', 'Dinner with the Games Society', 'Games Society', 'Benson', true],
  [0, '21:00', '23:00', 'Open Mic Night', 'Poetry Club', 'Benson Center patio', true],
  [0, '19:00', '20:30', 'Stargazing at Ricard', 'Astronomy Club', 'Ricard Observatory', false],
  [0, '18:30', '20:00', 'Open Studio Evening', 'Printmaking Club', 'Dowd Art Building', false],
  [1, '10:00', '11:00', 'Office hours: Data Structures', 'CSEN', 'SCDI 2nd floor', true],
  [1, '13:00', '14:30', 'Figure drawing', 'Art Club', 'Dowd Art Building', true],
  [1, '17:00', '18:00', 'Boba run', 'Chinese Student Association', 'Palm Drive', true],
  [2, '09:30', '11:00', 'Brunch club', 'Hospitality Society', 'Mission Gardens', true],
  [2, '14:00', '16:00', 'Garden shift', 'Forge Garden', 'Forge Garden', true],
  [2, '21:00', '22:30', 'Film night', 'Film Society', 'Fess Parker Studio Theatre', true],
  [3, '11:00', '12:00', 'Python lab', 'ACM', 'SCDI 1302', true],
  [3, '11:30', '12:30', 'Choir sectional', 'Chamber Singers', 'Music and Dance Building', true],
  [3, '16:00', '17:00', 'Board games', 'Games Society', 'Benson Lounge', true],
  [4, '12:00', '13:00', 'Lunch talk on climate', 'Environmental Studies', 'Kenna Hall', true],
  [4, '15:00', '18:00', 'Hack night', 'ACM', 'SCDI 1308', true],
  [4, '16:00', '17:00', 'Climbing', 'Climbing Club', 'Malley Center', true],
  [1, '18:00', '19:30', 'Mindfulness walk', 'Wellness Center', 'Mission Gardens', false],
  [2, '12:00', '13:00', 'Volunteer fair', 'Ignatian Center', 'Locatelli Center', false],
  // Real SCU listings from the reviewed event-intake branch, moved onto this week.
  [1, "10:30", "11:30", "Farm Stand: Student Hour", "SCU Sustainability", "The Forge Garden", false],
  [2, "11:00", "12:30", "Preserving Your Fall Harvest: Persimmon Jam", "SCU Sustainability", "The Forge Garden", false],
  [0, "19:00", "19:45", "LGBTQ+ Affinity Night Reception", "SCU Theatre and Dance", "Fess Lobby, SCU Performing Arts", false],
  [0, "18:30", "19:30", "Slices of Religious Life", "SCU Mission and Ministry", "Nobili Dining Room", false],
  [1, "11:00", "16:00", "Bucky's Closet Thrift Store", "SCU Sustainability", "Daly Science 317/318", false],
  [0, "18:00", "19:00", "Nourish Nights", "SCU Sustainability", "The Forge Garden", false],
  [2, "13:00", "14:00", "Glean Team", "SCU Sustainability", "The Forge Garden", false],
  [3, "17:00", "19:00", "Youth Environmental Justice Community Organizing Exchange", "SCU Mission and Ministry", "Williman Room, Benson Memorial Center", false],
  [4, "15:00", "17:00", "Ignatian Family Teach-In for Justice Watch Party", "SCU Mission and Ministry", "Center for Spirituality and Faith, Benson 105", false],
  [4, "11:45", "12:50", "Signs of the Times: Solidarity and Social Justice Panel", "SCU Mission and Ministry", "Forbes, Lucas Hall", false],
]
const EXTRAS_KEY = 'sidequest.demo-extras.v1'
// Made-up sample events that are plainly drop-in by nature: a fair, an open studio, a study jam,
// a garden shift, a drop-in review. Real SCU listings are left alone, because how to attend is a
// fact only the host sets (on Post), never a guess from a title.
const DROP_IN_KEY = 'sidequest.demo-dropin.v1'
const SAMPLE_DROP_IN = new Set(['Club fair sign-up', 'Study Jam', 'Open Studio Evening', 'Garden shift', 'Volunteer fair', 'Resume review drop-in'])
const SAMPLE_TAGS: Record<string, string[]> = {
  'Dinner with the Games Society': ['free-food'],
  'Lunch talk on climate': ['free-food', 'guest-speaker'],
  'Bronco Hackathon': ['free-food', 'registration'],
  'Hack night': ['free-food'],
  'Stargazing at Ricard': ['registration'],
  'Coffee tasting': ['free-food'],
  'Resume review drop-in': ['registration'],
  'Night market tasting': ['free-food'],
  'Bay Area hike': ['off-campus', 'registration'],
}
// [day offset, start, end, title, host, location]: free stretches where two events chain with a walk.
const EXTRA_ROWS: [number, string, string, string, string, string][] = [
  [0, '19:45', '20:45', 'Night market tasting', 'Hospitality Society', 'Benson'],
  [1, '14:45', '15:30', 'Coffee tasting', 'Coffee Club', 'Benson'],
  [1, '15:45', '16:45', 'Resume review drop-in', 'Career Center', 'Lucas Hall'],
  [3, '08:00', '10:30', 'Bay Area hike', 'Outdoors Club', 'Meet at the North Garage'],
]
try {
  if (localStorage.getItem(SEED_KEY) !== day(0)) {
    const rows = ROWS.map(([d, start, end, title, host, location], i) => ({
      id: uid(i), title, host_name: host, description: `${title}, hosted by ${host}. Sample data for the design review.`,
      location, event_date: day(d), start_time: `${start}:00`, end_time: `${end}:00`,
      // SCU posting policy: the primary student organizer, their contact and the Access Policy
      // Statement. Sample people with example.edu addresses (a reserved domain that reaches no one).,
    }))
    localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(rows))
    localStorage.setItem(PLANNED_IDS_KEY, JSON.stringify(ROWS.flatMap((r, i) => r[6] ? [uid(i)] : [])))
    // Two sample events you posted yourself: Stargazing and the Volunteer fair.
    localStorage.setItem(POSTED_IDS_KEY, JSON.stringify([uid(9), uid(24)]))
    localStorage.setItem(SEED_KEY, day(0))
  }
  // Tags, sources and a few more sample events (Nov 24). Added only to the standard sample week,
  // never to a catalog a test put in place. Tags go on made-up sample events only: real SCU
  // listings keep no tags, because a tag is a fact a host or reviewer has to set.
  const catalogRows = JSON.parse(localStorage.getItem(LOCAL_CATALOG_KEY) ?? '[]') as Record<string, unknown>[]
  if (localStorage.getItem(EXTRAS_KEY) !== day(0) && catalogRows[0]?.id === uid(0) && catalogRows[0]?.title === ROWS[0][3]) {
    const extra = EXTRA_ROWS.map(([d, start, end, title, host, location], i) => ({
      id: uid(100 + i), title, host_name: host, description: `${title}, hosted by ${host}. Sample data for the design review.`,
      location, event_date: day(d), start_time: `${start}:00`, end_time: `${end}:00`,
    }))
    const next = [...catalogRows.filter(row => !extra.some(e => e.id === row.id)), ...extra].map(row => {
      const title = String(row.title), tagged = SAMPLE_TAGS[title]
      return {
        ...row,
        ...(tagged ? { tags: tagged, tags_by: 'host' } : {}),
        ...(String(row.host_name).startsWith('SCU ') ? { source: 'scu-calendar' } : {}),
      }
    })
    localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(next))
    // You also host the Ceramics Club workshop, which is happening at 10:40, so the "food left" control shows.
    const posted = JSON.parse(localStorage.getItem(POSTED_IDS_KEY) ?? '[]') as string[]
    localStorage.setItem(POSTED_IDS_KEY, JSON.stringify([...new Set([...posted, uid(2)])]))
    localStorage.setItem(EXTRAS_KEY, day(0))
  }
  // How to attend (Nov 25). Marked only on the standard sample week, like the tags above.
  const sampleRows = JSON.parse(localStorage.getItem(LOCAL_CATALOG_KEY) ?? '[]') as Record<string, unknown>[]
  if (localStorage.getItem(DROP_IN_KEY) !== day(0) && sampleRows[0]?.id === uid(0) && sampleRows[0]?.title === ROWS[0][3]) {
    localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(sampleRows.map(row =>
      SAMPLE_DROP_IN.has(String(row.title)) && row.source !== 'scu-calendar' ? { ...row, attend: 'dropin' } : row)))
    localStorage.setItem(DROP_IN_KEY, day(0))
  }
  // The review starts on the flip cards; the switch on Discover changes it.
  // Round five picks: cards flip down like a postcard.
if (localStorage.getItem('sidequest.demo-layout-pick') !== 'flip-down') { localStorage.setItem(DISCOVER_LAYOUT_KEY, 'flip-down'); localStorage.setItem('sidequest.demo-layout-pick', 'flip-down') }
} catch { /* storage blocked: the app shows its own empty state */ }

if (!location.hash) location.hash = '#discover'
const now = () => { const d = new Date(); d.setHours(10, 40, 0, 0); return d }
const root = document.getElementById('root')
if (!root) throw new Error('Root element missing')
// The demo clock is fixed at 10:40 today, for the catalog and the screens alike.
// Lazy storage: a browser that blocks localStorage gets a visit-only memory store, never a blank page.
const catalog = { catalog: createEventCatalog(createBrowserEventTable(browserCatalogStorage), now), shared: false }
// Another host already said there are bagels left at Study Jam, six minutes before the demo clock.
const foodPostedAt = now().getTime() - 6 * 60_000
const initialFoodNotices = [{ eventId: uid(1), postedAt: foodPostedAt, expiresAt: foodPostedAt + 30 * 60_000 }]
document.documentElement.dataset.sqMotion = 'review'
applyLook(readLook())
document.documentElement.dataset.quiet = '1'
// The Look panel is for us, not for people using the app (Nov 24): hidden unless ?look is in the
// address or Shift+L is pressed. Saved looks still apply either way.
function LookWhenAsked() {
  const [on, setOn] = useState(() => new URLSearchParams(location.search).has('look'))
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.shiftKey && e.key.toLowerCase() === 'l' && !(e.target as HTMLElement)?.closest?.('input, textarea, select')) setOn(v => !v) }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [])
  return on ? <LookPanel /> : null
}
// ?google shows busy time brought in from Google Calendar beside busy time you added, so the
// review can check both colours. Sample only: it is never saved.
function sampleBusy(): BusyRange[] {
  const day = (k: number) => { const d = now(); d.setDate(d.getDate() + k); return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d) }
  return [
    { id: 'g1', date: day(0), start: '12:00', end: '13:00', source: 'calendar' },
    { id: 't1', date: day(0), start: '15:00', end: '16:30', source: 'typed' },
    { id: 'g2', date: day(1), start: '09:00', end: '10:00', source: 'calendar' },
    { id: 'g3', date: day(1), start: '11:15', end: '12:00', source: 'calendar' },
    { id: 't2', date: day(1), start: '14:00', end: '15:00', source: 'typed' },
  ]
}
const seedBusy = new URLSearchParams(location.search).has('google') ? sampleBusy() : undefined
// Dec 1, Cyn: the demo shows Connect Google in Bring in busy time. Allowing reloads with ?google (the sample week
// with Google's busy time); Disconnect reloads without it. The hash keeps the page (My Schedule).
const withGoogle = (on: boolean) => {
  const params = new URLSearchParams(location.search)
  if (on) params.set('google', ''); else params.delete('google')
  const query = params.toString().replace(/=(?=&|$)/g, '')
  return `${location.pathname}${query ? `?${query}` : ''}${location.hash || '#schedule'}`
}
const demoGoogle = {
  connected: seedBusy !== undefined,
  count: seedBusy?.filter(range => range.source === 'calendar').length ?? 0,
  connect: () => { window.location.assign(withGoogle(true)) },
  disconnect: () => { window.location.assign(withGoogle(false)) },
}
// ?login shows the sign-in screen with a stand-in for the server, so the review can walk every state:
// any @scu.edu address gets "a code", 123456 signs in, anything else is refused. Nothing is sent or saved.
function DemoApp({ kit }: { kit: NonNullable<Parameters<typeof App>[0]>['designKit'] }) {
  const wantLogin = new URLSearchParams(location.search).has('login')
  // ?gsetup offers Google Calendar in the setup pop-up. Connecting is a stand-in: it loads the sample week with Google's busy time.
  const wantGoogleSetup = new URLSearchParams(location.search).has('gsetup')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const later = <T,>(value: () => T) => new Promise<T>(done => { setBusy(true); setTimeout(() => { setBusy(false); done(value()) }, 500) })
  const emailAuth = wantLogin ? {
    enabled: true, busy, error, message: null, accounts: true,
    requestCode: (email: string) => later(() => {
      const ok = /^[^@\s]+@scu\.edu$/i.test(email.trim())
      setError(ok ? null : 'Enter a valid @scu.edu email address.')
      return ok
    }),
    verifyCode: (_email: string, code: string) => later(() => {
      const ok = code.trim() === '123456'
      setError(ok ? null : 'Incorrect or expired code. Try again.')
      if (ok) setSignedIn(true)
      return ok
    }),
    signOut: async () => { setSignedIn(false) },
  } : undefined
  return <App catalog={catalog} now={now} designReview designKit={kit} initialFoodNotices={initialFoodNotices} seedBusy={seedBusy} emailAuth={emailAuth} signedIn={signedIn} googleConnect={wantGoogleSetup ? () => { window.location.assign(`${location.pathname}?google#schedule`) } : undefined} demoGoogle={demoGoogle} />
}
// Groups, open invites and friends going (sample groups included) load here only, never in main.tsx.
void import('./view/DesignReview').then(({ kit }) => {
  createRoot(root).render(<StrictMode><DemoApp kit={kit} /><LookWhenAsked /></StrictMode>)
})
