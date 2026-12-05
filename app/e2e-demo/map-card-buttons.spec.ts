import { expect, test } from '@playwright/test'
import { NOW, shooter } from './helpers'

// Dec 1, Cyn: on the map, a building's card hid its two walk buttons below its hours and events, so
// she had to scroll for them every time. They stay in view, pinned at the bottom of the card, on phone and laptop.
for (const width of [390, 1280]) {
  test(`a building's card keeps Go here and Start here in view, and tells them apart (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
    await page.clock.install({ time: NOW })
    await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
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
    // Dec 1, Cyn picked option 10: "Go here" is solid with an arrow into the pin, "Start here" is outlined
    // with an arrow out of it, so the two are told apart without reading.
    const go = map.getByRole('button', { name: 'Go here' }), start = map.getByRole('button', { name: 'Start here' })
    await expect(go).toBeVisible()
    await expect(start).toBeVisible()
    const look = (b: typeof go) => b.evaluate(el => ({ ink: getComputedStyle(el).color, inside: getComputedStyle(el, '::after').backgroundColor, icon: !!el.querySelector('svg.walk-ic') }))
    const [g, st] = [await look(go), await look(start)]
    expect(g.icon && st.icon).toBe(true)
    expect(g.ink).toBe('rgb(255, 249, 236)') // cream on the solid red stroke
    expect(st.ink).toBe('rgb(117, 23, 40)') // maroon on paper, inside a maroon outline
    expect(st.inside).toBe('rgb(255, 250, 242)')
    expect(await inView(), 'buttons in view without scrolling').toBe(true)
    await shot('opened')
    // Scrolled halfway through the card, they are still there.
    await map.locator('#sideScroll').evaluate(el => { el.scrollTop = el.scrollHeight / 2 })
    expect(await inView(), 'buttons in view after scrolling').toBe(true)
    await shot('scrolled')
  })
}
