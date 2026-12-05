import { expect, test } from '@playwright/test'

// "Why it fits" on an opened ticket (Nov 28): the free stretch, where it comes from, and for a near miss
// the part you can make. The sample week has busy time, so tickets carry a fit mark.
const openTicket = async (page: import('@playwright/test').Page, title: string) => {
  await page.getByRole('button', { name: new RegExp(`^View details for ${title}`) }).first().click()
  await expect(page.locator('#sq-detail-title')).toHaveText(title)
}
// The sample week with busy time from Google Calendar and by hand, and setup already answered.
const open = async (page: import('@playwright/test').Page, _route: string, width: number) => {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
  await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
  await page.goto('/demo.html?google#discover')
  await page.locator('.sq-stub').first().waitFor()
}
const allEvents = async (page: import('@playwright/test').Page) => {
  const chip = page.locator('.sq-fitchip')
  if (await chip.getAttribute('aria-pressed') === 'true') await chip.click()
  await expect(chip).toHaveAttribute('aria-pressed', 'false')
}

for (const width of [390, 1280]) {
  test(`a ticket that fits says which free time, where it comes from, and what is spare (${width}px)`, async ({ page }, info) => {
    await open(page, 'discover', width)
    await openTicket(page, 'Nourish Nights')
    const why = page.locator('.sq-fitwhy')
    await expect(why.getByRole('heading', { name: 'Why it fits' })).toBeVisible()
    await expect(why).toContainText('Free 6–9pm')
    await expect(why).toContainText('Between Dinner with the Games Society and Open Mic Night')
    await expect(why).toContainText('Leaves 2 hr free')
    // Nothing to decide on a ticket that fits: the only action is the ticket's own Plan it.
    await expect(why.getByRole('button')).toHaveCount(0)
    // The strip is to scale and stays inside the ticket.
    const strip = (await why.locator('.sq-fitwhy-bar').boundingBox())!, card = (await page.locator('.sq-sticker-card').first().boundingBox())!
    expect(strip.x).toBeGreaterThanOrEqual(card.x)
    expect(strip.x + strip.width).toBeLessThanOrEqual(card.x + card.width + 1)
    await why.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`why-fits-${width}.png`) })
  })

  test(`a near miss offers the part you can make, and the plan remembers it (${width}px)`, async ({ page }, info) => {
    await open(page, 'discover', width)
    await allEvents(page)
    await openTicket(page, 'Coffee tasting')
    const why = page.locator('.sq-fitwhy')
    await expect(why.getByRole('heading', { name: 'Almost fits' })).toBeVisible()
    await expect(why).toContainText('Starts 15 min before your free time')
    await expect(why).toContainText('Busy time ends at 3pm')
    await expect(why).toContainText('Last 30 min fits your free time')
    const go = why.getByRole('button', { name: 'Plan to arrive at 3pm' })
    // Measured once the ticket has finished opening (it grows into place).
    await expect.poll(async () => (await go.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await why.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`why-almost-${width}.png`) })
    await go.click()
    // It is planned like any other event, and the ticket now carries the reminder with a way to drop it.
    await expect(page.locator('.sq-toast').first()).toContainText('Coffee tasting')
    const note = page.locator('.sq-fitwhy-note')
    await expect(note).toContainText('Arrive at 3pm')
    await expect(page.locator('.sq-fitwhy')).toHaveCount(0)
    await page.reload()
    await allEvents(page)
    await openTicket(page, 'Coffee tasting')
    await expect(page.locator('.sq-fitwhy-note')).toContainText('Arrive at 3pm')
    await page.getByRole('button', { name: 'Remove reminder' }).click()
    await expect(page.locator('.sq-fitwhy-note')).toHaveCount(0)
  })

  test(`a ticket outside your free time says so and offers nothing (${width}px)`, async ({ page }) => {
    await open(page, 'discover', width)
    await allEvents(page)
    await openTicket(page, 'Farm Stand: Student Hour')
    const why = page.locator('.sq-fitwhy')
    await expect(why.getByRole('heading', { name: "Doesn't fit" })).toBeVisible()
    await expect(why).toContainText('Outside your free time')
    await expect(why.getByRole('button')).toHaveCount(0)
  })
}
