import { expect, test, type Page } from '@playwright/test'
import { open, shooter } from './helpers'

// Nov 30: Professor Kandel asked for words on the plans in the week and for colour, and Cyn asked for overlaps
// handled the way Google Calendar does it. The demo's Tuesday has both kinds of overlap: Study Jam and Ceramics
// start together (side by side), Poetry starts half an hour later and Climbing starts during the Hackathon
// (each steps in on top, a little to the right).
const plan = (page: Page, title: string) => page.locator('.sq-wk-open .sq-wk-plan', { hasText: title })
const rect = (page: Page, title: string) => plan(page, title).evaluate(e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom } })
/** Which plan is drawn at a point, by its id. */
const planAt = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => (document.elementFromPoint(x, y)?.closest('[data-plan]') as HTMLElement | null)?.dataset.plan ?? null, [x, y])

for (const width of [390, 1280]) {
  test(`every plan in the week is named and coloured, and overlaps read like Google Calendar (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await open(page, 'discover/when', width)
    await expect(plan(page, 'Study Jam')).toBeVisible()
    await shot('week')

    // Words on every plan, and the top line of each name is not hidden under another plan.
    const plans = page.locator('.sq-wk-open .sq-wk-plan')
    for (const p of await plans.all()) {
      await expect(p.locator('b')).not.toBeEmpty()
      const id = await p.getAttribute('data-plan')
      await p.scrollIntoViewIfNeeded()
      const name = await p.locator('b').evaluate(e => { const r = e.getBoundingClientRect(); return { x: r.left + 4, y: r.top + 5 } })
      expect(await planAt(page, name.x, name.y), `the name of ${await p.locator('b').textContent()} is covered`).toBe(id)
    }

    // Not all white: plans of different kinds get different colours.
    const fills = await page.locator('.sq-wk-plan').evaluateAll(els => new Set(els.map(e => getComputedStyle(e).backgroundColor)).size)
    expect(fills).toBeGreaterThan(2)

    // Start together: side by side, same top, no overlap across.
    const jam = await rect(page, 'Study Jam'), ceramics = await rect(page, 'Ceramics Workshop')
    expect(Math.abs(jam.top - ceramics.top)).toBeLessThan(1)
    expect(jam.right).toBeLessThanOrEqual(ceramics.left + 1)

    // Start later: steps in on top, a little to the right, and is the one drawn there.
    await plan(page, 'Climbing Club Intro').scrollIntoViewIfNeeded()
    const hack = await rect(page, 'Bronco Hackathon'), climb = await rect(page, 'Climbing Club Intro')
    expect(climb.left).toBeGreaterThan(hack.left + 4)
    expect(climb.top).toBeGreaterThan(hack.top + 10)
    const climbId = await plan(page, 'Climbing Club Intro').getAttribute('data-plan')
    expect(await planAt(page, (climb.left + climb.right) / 2, (climb.top + climb.bottom) / 2)).toBe(climbId)

    // A tap still brings a plan to the front with its full name and time.
    await plan(page, 'Bronco Hackathon').click({ position: { x: 6, y: 6 } })
    await expect(plan(page, 'Bronco Hackathon')).toHaveClass(/sq-wk-front/)
    await expect(plan(page, 'Bronco Hackathon').locator('small')).toBeVisible()
    await shot('tapped-forward')
  })
}
