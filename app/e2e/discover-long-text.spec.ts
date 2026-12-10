import { expect, test, type Page } from '@playwright/test'

// Extreme but valid posts, like the stress test a teammate sent to the live catalog:
// a 120-character title with no spaces, a long location, and a 2,000-character description.
const LONG_ID = '33333333-3333-4333-8333-333333333333'
const SHORT_ID = '44444444-4444-4444-8444-444444444444'
const LONG_TITLE = '&'.repeat(120)
const LONG_LOCATION = 'Benson Memorial Center, second floor, the room at the very end of the hallway past the bookstore'

async function seed(page: Page) {
  await page.clock.install({ time: new Date('2030-11-07T17:00:00Z') })
  await page.goto('/')
  await page.evaluate(({ LONG_ID, SHORT_ID, LONG_TITLE, LONG_LOCATION }) => {
    const common = { host_name: 'Club', event_date: '2030-11-07', start_time: '14:00:00', end_time: '15:00:00' }
    localStorage.setItem('sidequest.local-catalog.v1', JSON.stringify([
      { ...common, id: LONG_ID, title: LONG_TITLE, description: '&'.repeat(2000), location: LONG_LOCATION },
      { ...common, id: SHORT_ID, title: 'Choir', description: 'Sing together.', location: 'Music Hall' },
    ]))
  }, { LONG_ID, SHORT_ID, LONG_TITLE, LONG_LOCATION })
  await page.reload()
}

const stubFor = (page: Page, title: string) => page.getByRole('button', { name: `View details for ${title}` })

test('long posts show in full on the trail without filling it, and the details card shows everything within the screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await seed(page)
  const long = stubFor(page, LONG_TITLE)
  await expect(long).toBeVisible()

  // The card grows with a long title; nothing is cut off with "…", and it never fills the screen.
  const longBox = (await long.boundingBox())!
  expect(longBox.height).toBeLessThan(560)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  // The details card has the full title, and the Plan button stays on screen.
  await long.click()
  const card = page.getByRole('region', { name: LONG_TITLE })
  await expect(card.getByRole('heading', { name: LONG_TITLE })).toBeVisible()
  await expect(card).toHaveClass(/sq-flip-done/)
  await expect(card.locator('.sq-flip-back').getByText(LONG_LOCATION, { exact: true })).toBeVisible()
  // Inline details can grow vertically. Preserve all content and reach the Plan button without sideways scrolling.
  await expect(card.getByText('&'.repeat(2000), { exact: true })).toBeVisible()
  await card.getByRole('button', { name: '+ Plan to attend' }).scrollIntoViewIfNeeded()
  await expect(card.getByRole('button', { name: '+ Plan to attend' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: test.info().outputPath('long-text-desktop.png') })
})

test('desktop opens the selected ticket inline and returns focus to it on close', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await seed(page)
  const choir = stubFor(page, 'Choir')
  await choir.click()
  const card = page.getByRole('region', { name: 'Choir' })
  await expect(card.getByText('Sing together.')).toBeVisible()
  await expect(page.getByRole('complementary')).toHaveCount(0)
  await expect(stubFor(page, LONG_TITLE)).toBeVisible()
  await card.getByRole('button', { name: 'Close details' }).click()
  await expect(card).toHaveCount(0)
  await expect(choir).toBeFocused()
})

test('on a phone, the long details still open in the sheet and the Plan button can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await seed(page)
  await stubFor(page, LONG_TITLE).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: LONG_TITLE })).toBeVisible()
  const plan = dialog.getByRole('button', { name: '+ Plan to attend' })
  await plan.scrollIntoViewIfNeeded()
  await expect(plan).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
