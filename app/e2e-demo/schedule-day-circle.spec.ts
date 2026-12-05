import { expect, test, type Locator } from '@playwright/test'
import { shooter } from './helpers'

// Nov 30, Cyn: on My Schedule the lettering ran out of the day circle and today's circle was gold with
// near-black text. Today is maroon with cream lettering, as on Discover, and every letter stays inside the rim,
// on a day that shows its month too: the clock is set to Saturday 28 Nov so the week crosses into December.
const fit = (bubble: Locator) => bubble.evaluate(e => {
  const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2
  // The farthest corner of any line of lettering, from the circle's middle.
  const far = Math.max(...[...e.children].map(c => {
    const range = document.createRange(); range.selectNodeContents(c); const t = range.getBoundingClientRect()
    return Math.max(...[[t.left, t.top], [t.right, t.top], [t.left, t.bottom], [t.right, t.bottom]].map(([x, y]) => Math.hypot(x - cx, y - cy)))
  }))
  return { radius: r.width / 2, far, fill: getComputedStyle(e).backgroundColor, color: getComputedStyle(e).color }
})

for (const width of [390, 1280]) {
  test(`My Schedule's day circle: today is maroon, and the lettering stays inside (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
    await page.clock.install({ time: new Date('2026-11-28T18:40:00Z') })
    await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
    await page.goto('/demo.html#schedule')
    await page.addStyleTag({ content: '[class*=toast]{visibility:hidden!important}' })
    const head = page.locator('.sqm-dayhead').first()
    await head.scrollIntoViewIfNeeded()
    const today = await fit(head.locator('.sq-bubble'))
    expect(today.fill).toBe('rgb(117, 23, 40)')
    expect(today.color).toBe('rgb(255, 250, 242)')
    expect(today.far, 'lettering reaches the rim').toBeLessThan(today.radius - 2)
    await shot('today')
    // Every other day of the week, opened in turn: gold, and the lettering (month included) inside the rim.
    const leaves = page.locator('.sq-week .sq-dayleaf')
    let months = 0
    for (let i = 1; i < await leaves.count(); i++) {
      await leaves.nth(i).click()
      const bubble = page.locator('.sqm-dayhead .sq-bubble').first()
      if (!(await bubble.count())) continue
      months += await bubble.locator('.sq-bubble-month').count()
      const day = await fit(bubble)
      expect(day.fill).toBe('rgb(232, 170, 36)')
      expect(day.far, `lettering reaches the rim on leaf ${i}`).toBeLessThan(day.radius - 2)
    }
    expect(months, 'a day showing its month was checked').toBeGreaterThan(0)
    await shot('last-day')
  })
}
