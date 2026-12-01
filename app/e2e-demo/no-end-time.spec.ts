import { expect, test, type Page } from '@playwright/test'
import { open, shooter } from './helpers'

// Nov 30, Cyn: SCU lists real student events with a start and no end (the Tree Lighting, Student Mass,
// Music@Noon). They are listed, two hours are assumed for planning, and every screen says "end not given"
// and draws an open, fading tail instead of a known end. Two such listings are added to the sample week here.
const TREE = '99999999-0000-4000-8000-000000000001', NOON = '99999999-0000-4000-8000-000000000002'
async function addNoEndListings(page: Page) {
  await page.evaluate(([tree, noon]) => {
    const d = new Date(), p = (n: number) => String(n).padStart(2, '0')
    const day = (k: number) => { const x = new Date(d); x.setDate(x.getDate() + k); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}` }
    const rows = JSON.parse(localStorage.getItem('sidequest.local-catalog.v1') ?? '[]')
    rows.push(
      { id: tree, title: 'Christmas Tree Lighting', host_name: 'SCU Mission and Ministry', description: 'See the official SCU listing.', location: 'Mission Santa Clara',
        event_date: day(2), start_time: '19:00:00', end_time: '21:00:00', end_assumed: true, source: 'scu-calendar' },
      { id: noon, title: 'Music@Noon Student Recital', host_name: 'SCU Arts and Sciences', description: 'See the official SCU listing.', location: 'Music and Dance Building',
        event_date: day(1), start_time: '12:00:00', end_time: '14:00:00', end_assumed: true, source: 'scu-calendar' },
    )
    localStorage.setItem('sidequest.local-catalog.v1', JSON.stringify(rows))
    const planned = JSON.parse(localStorage.getItem('sidequest.planned-event-ids.v1') ?? '[]')
    localStorage.setItem('sidequest.planned-event-ids.v1', JSON.stringify([...planned, tree]))
  }, [TREE, NOON])
  await page.reload()
}

for (const width of [390, 1280]) {
  test(`a listing with no end time says so and fades out, with two hours assumed (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await open(page, 'discover', width)
    await addNoEndListings(page)

    // Discover: the ticket says "end not given" where an end would be, and its length is "about 2 hr".
    const ticket = page.locator('.sq-stub', { hasText: 'Music@Noon Student Recital' }).first()
    await ticket.scrollIntoViewIfNeeded()
    await expect(ticket.locator('.sq-stub-time small')).toHaveText('end not given')
    await expect(ticket.locator('.sq-stub-time em')).toContainText(/about 2 hr/i)
    await shot('discover-ticket')

    // My Schedule's week: the planned listing is a two-hour block that fades out at the bottom.
    await page.goto('/demo.html#schedule')
    await page.locator('.sq-week .sq-dayleaf').nth(2).click()
    const block = page.locator('.sq-wk-open .sq-wk-plan', { hasText: 'Christmas Tree Lighting' })
    await expect(block).toHaveClass(/sq-wk-tail/)
    expect(await block.evaluate(e => getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage)).toContain('linear-gradient')
    await block.scrollIntoViewIfNeeded()
    await shot('week-tail')
    // Tapped forward, it shows whole and says the end is not given.
    await block.click({ position: { x: 8, y: 8 } })
    await expect(block.locator('small')).toHaveText('7pm, end not given')

    // The trail: a start ring, no end ring, and a line that fades out.
    await page.getByRole('button', { name: 'Trail' }).click()
    const trailPlan = page.locator('.sqm-plan[data-event-id="' + TREE + '"]')
    await expect(trailPlan).toHaveAttribute('aria-label', /7pm, end not given/)
    expect(await trailPlan.evaluate(e => getComputedStyle(e).backgroundImage)).toContain('linear-gradient')
    expect(await trailPlan.evaluate(e => e.parentElement!.querySelectorAll('.sqm-ring-end').length)).toBe(0)
    await trailPlan.scrollIntoViewIfNeeded()
    await shot('trail-tail')
  })
}
