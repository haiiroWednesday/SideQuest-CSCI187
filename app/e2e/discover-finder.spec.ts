import { expect, test } from '@playwright/test'
import { sharedCatalogHttpFixture } from './helpers/sharedCatalog'
import { campusDateFromToday } from '../tests/fixtures/campusDateValue'
import type { EventRow } from '../src/model/eventCatalog'

const URL = 'http://127.0.0.1:5178'
const today = new Date()
const rows: EventRow[] = Array.from({ length: 43 }, (_, i) => ({
  id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}`,
  title: i === 42 ? 'Café Concert' : 'Open Studio ' + i,
  host_name: i === 42 ? 'Music Society' : 'Art Club',
  description: 'A public student gathering at the library.',
  location: 'University Library',
  event_date: campusDateFromToday(i + 2, today), start_time: '15:00:00', end_time: '16:00:00',
}))

for (const width of [390, 1280]) {
  test(`shared Discover filters the full list and opens a readable ticket at ${width}px`, async ({ browser }, info) => {
    const context = await browser.newContext({ viewport: { width, height: 844 },
      timezoneId: 'Asia/Tokyo', hasTouch: width === 390, reducedMotion: width === 390 ? 'reduce' : 'no-preference' })
    try {
      await sharedCatalogHttpFixture(rows).attach(context)
      await context.addInitScript(() => sessionStorage.setItem('sidequest.setup.later.v2:device', '1'))
      const page = await context.newPage()
      await page.goto(URL)
      const input = page.getByRole('searchbox', { name: 'Search by event, host or place' })
      const tickets = page.locator('[data-flip-id]')
      const calendar = page.getByRole('button', { name: /Filter by date/ })
      await expect(page.locator('.sq-finder-head p')).toHaveText('43 events')
      await expect(tickets).toHaveCount(32)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      await input.fill('soc cafe lib')
      await expect(tickets).toHaveCount(1)
      await expect(tickets.first()).toContainText('Café Concert')
      await expect(tickets.first().getByRole('button')).toHaveAccessibleName(/View details for Café Concert.*Music Society.*University Library/)
      await calendar.click()
      const dialog = page.getByRole('dialog', { name: 'Choose an event date' })
      await expect(dialog.getByRole('button', { name: /, 1 event$/ })).toHaveCount(1)
      await dialog.getByRole('button', { name: /, 1 event$/ }).click()
      await expect(dialog).not.toBeVisible()
      await expect(calendar).toBeFocused()
      await input.fill('pottery')
      await expect(page.getByText('No matching events.')).toBeVisible()
      await page.getByRole('button', { name: 'Clear search and date' }).click()
      await expect(tickets).toHaveCount(32)
      await expect(input).toHaveValue('')
      const target = tickets.nth(3).locator('.sq-stub')
      await target.evaluate(button => {
        button.scrollIntoView({ block: 'center' })
        window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight + 110)
      })
      if (width === 390) await target.tap()
      else await target.click()
      const title = page.locator('.sq-flip-done #sq-detail-title')
      await expect(title).toHaveText('Open Studio 3')
      await expect(page.getByRole('button', { name: 'Plan it' })).toBeEnabled()
      await expect.poll(async () => {
        const box = await title.boundingBox()
        const action = await page.locator('.sq-quiet-act').boundingBox()
        return Boolean(box && action && box.y > 0 && box.y + box.height < action.y)
      }).toBe(true)
      await page.screenshot({ path: info.outputPath('opened.png') })
      await input.click()
      await input.fill('studio')
      await expect(title).toHaveCount(0)
      await expect(page.locator('.sq-flip')).toHaveCount(0)
      await expect(input).toBeFocused()
      await input.press('Escape')
      await expect(input).toHaveValue('')
      await page.getByRole('button', { name: 'Ask SideQuest' }).click()
      const ask = page.getByRole('searchbox', { name: 'I’m in the mood for' })
      await ask.fill('concert')
      await ask.press('Enter')
      await page.getByRole('button', { name: 'View Café Concert' }).press('Enter')
      await expect(title).toHaveText('Café Concert')
      await expect.poll(async () => {
        const box = await title.boundingBox()
        const action = await page.locator('.sq-quiet-act').boundingBox()
        const close = await page.getByRole('button', { name: 'Close details' }).boundingBox()
        return Boolean(box && action && close && close.y > (width === 390 ? 58 : 0) && box.y + box.height < action.y)
      }).toBe(true)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('button', { name: 'View details for Café Concert' })).toBeFocused()
      await page.goto(URL + '/#discover/' + rows[42].event_date)
      await expect(tickets).toHaveCount(1)
      await expect(tickets.first()).toContainText('Café Concert')
    } finally { await context.close() }
  })
}

test('a short phone shows the full event name above Plan it', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion: 'reduce',
  })
  try {
    const concerts = [
      'Winter Jazz Band & Combos Festival',
      'An Evening at the Music Recital Hall with the University Jazz Band, Student Combos and Special Guests',
    ].map((title, i) => ({ ...rows[i], title, location: 'Music Recital Hall' }))
    await sharedCatalogHttpFixture(concerts).attach(context)
    const photo = concerts[0].id
    await context.route('**/api/events/photos', route =>
      route.fulfill({ json: { photos: { [photo]: 'On campus' } } }))
    await context.route('**/api/events/photo/' + photo, route =>
      route.fulfill({ path: 'src/view/assets/fac-mission.png' }))
    await context.addInitScript(() => sessionStorage.setItem('sidequest.setup.later.v2:device', '1'))
    const page = await context.newPage()
    await page.goto(URL)
    for (const concert of concerts) {
      await page.getByRole('button', { name: 'View details for ' + concert.title }).tap()
      const title = page.locator('.sq-flip-done #sq-detail-title')
      await expect(title).toHaveText(concert.title)
      await expect(page.getByRole('button', { name: 'Plan it' })).toBeEnabled()
      await expect.poll(async () => {
        const heading = await title.boundingBox()
        const action = await page.locator('.sq-quiet-act').boundingBox()
        return Boolean(heading && action && heading.y > 0 && heading.y + heading.height < action.y && action.y < 568)
      }).toBe(true)
      if (concert.id === photo) {
        const picture = page.locator('.sq-quiet-pic button')
        await expect(picture.getByRole('img')).toHaveCSS('object-fit', 'contain')
        await picture.press('Enter')
        const viewer = page.getByRole('dialog', { name: 'Picture for ' + concert.title })
        await expect(viewer.getByRole('button', { name: 'Close' })).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(viewer).toHaveCount(0)
        await expect(picture).toBeFocused()
        await expect(title).toBeVisible()
      }
      await page.getByRole('button', { name: 'Close details' }).tap()
      await expect(title).toHaveCount(0)
    }
  } finally { await context.close() }
})

test('a compact ticket reaches its resting width before the turn finishes', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'no-preference' })
  try {
    await sharedCatalogHttpFixture([rows[0]]).attach(context)
    await context.addInitScript(() => sessionStorage.setItem('sidequest.setup.later.v2:device', '1'))
    const page = await context.newPage()
    await page.goto(URL)
    const stub = page.locator('[data-flip-id] .sq-stub')
    await expect(stub).toBeVisible()
    // Capture the last size in the real Web Animation, even on a slow runner
    // where the animation may have finished before Playwright can sample it.
    await page.evaluate(async () => {
      await document.fonts.ready
      const animate = Element.prototype.animate
      Element.prototype.animate = function (frames, options) {
        const motion = animate.call(this, frames, options)
        if (this.matches('.sq-flip') && Array.isArray(frames) && frames.at(-1)?.width) {
          this.setAttribute('data-landing-width', String(frames.at(-1)?.width))
        }
        return motion
      }
    })
    await stub.tap()
    const ticket = page.locator('.sq-flip-done')
    await expect(ticket).toBeVisible()
    const difference = await ticket.evaluate(el =>
      Math.abs(parseFloat(el.getAttribute('data-landing-width') ?? '') - parseFloat(getComputedStyle(el).width)))
    expect(difference).toBeLessThan(1)
  } finally { await context.close() }
})
