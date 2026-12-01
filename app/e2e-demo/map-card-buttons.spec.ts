import { expect, test } from '@playwright/test'
import { NOW, shooter } from './helpers'

// Dec 1, Cyn: on the map, a building's card hid "Walk there" and "Walk from here" below its hours and events, so
// she had to scroll for them every time. They stay in view, pinned at the bottom of the card, on phone and laptop.
for (const width of [390, 1280]) {
  test(`a building's card keeps its two walk buttons in view (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
    await page.clock.install({ time: NOW })
    await page.addInitScript(() => { try { localStorage.setItem('sidequest.setup.v1', 'done') } catch { /* no storage */ } })
    await page.goto('/demo.html#map/benson')
    const map = page.frameLocator('iframe').first()
    const card = map.locator('.sticker')
    await expect(card).toContainText('Benson Memorial Center')
    // Benson's card is long (hours, inside, built, events), longer than the panel.
    const inView = async () => map.locator('.sticker .actions').evaluate(el => {
      const box = el.getBoundingClientRect(), side = document.getElementById('side')!.getBoundingClientRect()
      return box.top >= side.top && box.bottom <= Math.min(side.bottom, innerHeight) + 1
    })
    expect(await card.evaluate(el => el.scrollHeight > document.getElementById('sideScroll')!.clientHeight)).toBe(true)
    await expect(map.getByRole('button', { name: 'Walk there' })).toBeVisible()
    await expect(map.getByRole('button', { name: 'Walk from here' })).toBeVisible()
    expect(await inView(), 'buttons in view without scrolling').toBe(true)
    await shot('opened')
    // Scrolled halfway through the card, they are still there.
    await map.locator('#sideScroll').evaluate(el => { el.scrollTop = el.scrollHeight / 2 })
    expect(await inView(), 'buttons in view after scrolling').toBe(true)
    await shot('scrolled')
  })
}
