import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 9: SmartPrint printers are a layer in the Key. The list is SCU's own (SmartPrint Printer Locations). The badge says
// black and white (black), colour (purple) or both (split), and a place's card says where in the building.
for (const width of [390, 1280]) test(`printers: a Key filter, a list and a card fact, only while the filter is on (${width}px)`, async ({ page }) => {
  await open(page, 'map', width)
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => { const f = find(); return f ? f.evaluate('Boolean(window.__map && window.__map.PRINT_AT)').catch(() => false) : false }, { timeout: 15_000 }).toBe(true)
  const f = find()!
  const at = await f.evaluate(() => { const m = (window as any).__map; return { n: Object.keys(m.PRINT_AT).length, missing: Object.keys(m.PRINT_AT).filter(l => !m.PL.some((p: any) => p.label === l)), kinds: Object.fromEntries(['Library', 'SCDI', 'Swig', 'Heafey', 'Charney'].map(l => [l, m.PRINT_AT[l][0]])) } })
  expect(at.n).toBe(20)
  expect(at.missing, 'every printer building is a place on the map').toEqual([])
  expect(at.kinds).toEqual({ Library: 'both', SCDI: 'color', Swig: 'bw', Heafey: 'both', Charney: 'both' })

  expect(await f.evaluate(() => { const m = (window as any).__map; return m.kindsAt(m.PL.find((p: any) => p.label === 'Swig')).includes('print') }), 'off until asked for').toBe(false)
  // like the bus stops: a place's card says nothing about printing until the Printers filter is on
  await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Library')) })
  await expect(f.locator('.sticker .facts')).toBeVisible()
  await expect(f.locator('.sticker .facts dt', { hasText: 'Printing' })).toHaveCount(0)
  await f.locator('#tkClose').click()
  await f.locator('#legendBtn').click()
  await f.locator('#themes [data-th="print"]').click()
  await expect(f.locator('#legendOn .kb.kprint')).toHaveCount(1)
  expect(await f.evaluate(() => { const m = (window as any).__map; return m.kindsAt(m.PL.find((p: any) => p.label === 'Swig')).includes('print') })).toBe(true)
  // the three badges are told apart by their background, and each page has three lines
  await expect(f.locator('.pkeys li')).toHaveText(['Black and white', 'Colour', 'Both'])
  const bg = await f.locator('.pkeys .kb').evaluateAll(els => els.map(el => getComputedStyle(el).backgroundColor + '|' + (getComputedStyle(el).backgroundImage !== 'none')))
  expect(new Set(bg).size).toBe(3)
  expect(await f.locator('.pkeys .kb.p-bw svg path[stroke]').count()).toBe(3)
  await expect(f.locator('.pkeys + .index [data-id]')).toHaveCount(20)
  await expect(f.locator('.pkeys + .index li', { hasText: 'Sobrato Campus for Discovery' })).toContainText('Colour · 2nd floor, Room 2306')

  await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Library')) })
  const fact = f.locator('.sticker .facts dd', { hasText: 'Black and white and colour' })
  await expect(fact).toContainText('Black and white and colour')
  // no prices or source lines: the map says where a printer is, and nothing else
  await expect(f.locator('.sticker, .index-wrap, #panel').filter({ hasText: /¢|SmartPrint/ })).toHaveCount(0)
})
