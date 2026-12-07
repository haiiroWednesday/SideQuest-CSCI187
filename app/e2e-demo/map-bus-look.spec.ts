import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 7: the bus card and the bus list wear the app's look. The badge is the round badge from the map (it had come out
// as a square block on the card and a wide rectangle in the list), and the links are the app's ink, not browser blue.
for (const width of [390, 1280]) test(`bus stop card and list: round badge, no browser-blue links (${width}px)`, async ({ page }) => {
  await open(page, 'map', width)
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => { const f = find(); return f ? f.evaluate('Boolean(window.__map && window.__map.BUS && window.__map.BUS.length)').catch(() => false) : false }, { timeout: 15_000 }).toBe(true)
  const f = find()!
  await f.locator('#legendBtn').click()
  await f.locator('#themes [data-th="bus"]').click()
  await f.locator('#legendBtn').click()
  const round = (sel: string) => f.locator(sel).first().evaluate(el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return Math.abs(r.width - r.height) < 1 && r.width >= 24 && s.borderRadius === '50%' })
  await expect(f.locator('.index [data-bus]').first()).toBeAttached()
  expect(await round('.index [data-bus] .kb'), 'list badge').toBe(true)
  await f.evaluate('window.__map.selectBus(window.__map.BUS[0])')
  await expect(f.locator('.sticker .stub-num .kb')).toBeVisible()
  expect(await round('.sticker .stub-num .kb'), 'card badge').toBe(true)
  const links = await f.locator('.sticker .actions a').evaluateAll(els => els.map(el => ({ text: el.textContent!.trim(), colour: getComputedStyle(el).color, h: el.getBoundingClientRect().height })))
  expect(links.map(l => l.text)).toEqual(['Walking directions', 'VTA service alerts', 'Stop source'])
  for (const l of links) {
    expect(l.colour, l.text).not.toBe('rgb(0, 0, 238)')
    expect(l.h, `${l.text} tap target`).toBeGreaterThanOrEqual(44)
  }
})
