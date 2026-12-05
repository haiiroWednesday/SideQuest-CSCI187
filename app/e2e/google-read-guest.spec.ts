import { expect, test, type Page } from '@playwright/test'

// The welcome sheet and the week are drawn only in the designed build, so the button itself is covered in
// tests/google.read.view.test.tsx; here the app's side of the return trip runs against the built server.

// Dec 2 playtest: signed out, Google Calendar is one button and one tab. You leave for Google's consent and
// come back to My Schedule with the week's busy time already in place, in Google blue, with Undo.
const app = 'http://127.0.0.1:5177'
const block = { date: '2030-11-09', start: '09:00', end: '10:30' }

async function fakeGoogle(page: Page, pickups: { n: number }) {
  await page.route('**/api/google/status', r => r.fulfill({ json: { calendar: { enabled: true, connected: false, exportEnabled: false }, routes: { enabled: false }, places: { enabled: false } } }))
  await page.route('**/api/google/calendar/guest/connect', r => r.fulfill({ json: { authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth?guest=1' } }))
  await page.route('**/api/google/calendar/guest/pickup', r => { pickups.n++; return r.fulfill({ json: { blocks: [block] } }) })
  // Google sends the person back to the app in the same tab, as the server's callback does.
  await page.context().route('https://accounts.google.com/**', r => r.fulfill({ status: 302, headers: { location: app + '/#google/read' } }))
}

test('back from Google in the same tab, the week comes in at once, with no second tab and nothing to press', async ({ page, context }) => {
  const pickups = { n: 0 }
  await page.addInitScript(() => sessionStorage.setItem('sidequest.setup.later.v2:device', '1'))
  await fakeGoogle(page, pickups)
  const pages = context.pages().length
  await page.goto(app + '/#google/read')
  await expect(page.getByText('Brought in 1 busy time from Google Calendar, in blue.')).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Return to SideQuest' })).toHaveCount(0)
  expect(context.pages().length).toBe(pages)
  expect(new URL(page.url()).hash).toBe('#schedule')
  expect(pickups.n).toBe(1)
})

test('a declined consent comes back to the app and says nothing was shared', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('sidequest.setup.later.v2:device', '1'))
  await page.goto(app + '/#google/read-declined')
  await expect(page.getByText('Nothing was shared with SideQuest.')).toBeAttached()
  expect(new URL(page.url()).hash).toBe('#schedule')
})
