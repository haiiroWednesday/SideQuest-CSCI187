import { expect, test, type Frame, type Page } from '@playwright/test'
import { open } from './helpers'

// Dec 6: the map's filters are symbols in coloured badges (round, square for parking) and they live in the key, so
// nothing but the search box sits over the map. Food and parking badges stand on the map where those are, and picking
// a kind puts its badge on its buildings. Event tickets are unchanged. With no route, there is no location note: the
// arrow button is the location control.

async function mapFrame(page: Page): Promise<Frame> {
  await expect(page.frameLocator('.sq-map-frame').locator('canvas').first()).toBeVisible()
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => {
    const f = find()
    return f ? f.evaluate('Boolean(window.__map && window.__map.EV && window.__map.EV.ready)').catch(() => false) : false
  }, { timeout: 15_000 }).toBe(true)
  return find()!
}
const NAMES = { class: ['Classes', 'Classes'], home: ['Housing', 'Housing'], life: ['Food and student life', 'Food & life'], arts: ['Arts and culture', 'Arts'],
  sport: ['Athletics', 'Athletics'], office: ['Offices', 'Offices'], park: ['Parking', 'Parking'], gnr: ['All-gender restrooms', 'Restrooms'], open: ['Open now', 'Open now'], bus: ['Bus stops', 'Bus stops'], print: ['Printers', 'Printers'] } as const

for (const width of [390, 1280]) {
  test(`the filters are symbol rows inside the key, not a row over the map (${width}px)`, async ({ page }, info) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    await page.waitForTimeout(1200)
    await page.screenshot({ path: info.outputPath(`map-closed-key-${width}.png`) })
    // Over the map at rest: the search box only. No filter row, no location note.
    expect(await frame.locator('.tools #themes').count()).toBe(0)
    await expect(frame.locator('#themes')).toBeHidden()
    await expect(frame.locator('#meNote')).toBeHidden()
    await expect(frame.locator('#zme')).toBeVisible()
    await frame.locator('#legendBtn').click()
    await page.screenshot({ path: info.outputPath(`map-open-key-${width}.png`) })
    const row = await frame.locator('#legend #themes [data-th]').evaluateAll(els => els.map(el => {
      const badge = el.querySelector('.kb'), r = el.getBoundingClientRect(), b = badge?.getBoundingClientRect()
      return { th: (el as HTMLElement).dataset.th!, label: el.getAttribute('aria-label'), text: el.textContent!.trim(), paths: badge?.querySelectorAll('svg path').length ?? 0,
        square: badge?.classList.contains('sq') ?? false, colour: badge ? getComputedStyle(badge).backgroundColor : '', w: r.width, h: r.height, badge: b ? Math.round(b.width) : 0,
        inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }
    }))
    expect(row.map(r => r.th)).toEqual(Object.keys(NAMES))
    for (const r of row) {
      const [full, short] = NAMES[r.th as keyof typeof NAMES]
      expect(r.label, r.th).toBe(full)
      expect(r.text, r.th).toBe(short)
      expect(r.paths, `${r.th} has a drawn symbol`).toBeGreaterThan(0)
      expect(r.badge, r.th).toBeGreaterThanOrEqual(24)
      expect(r.colour, r.th).not.toBe('rgba(0, 0, 0, 0)')
      expect(Math.min(r.w, r.h), `${r.th} tap target`).toBeGreaterThanOrEqual(44)
      expect(r.square, r.th).toBe(r.th === 'park')
      expect(r.inside, `${r.th} is on screen with the key open`).toBe(true)
    }
    // The symbols replace the old hatch-pattern and primary/secondary-use key.
    await expect(frame.locator('#legendBody')).not.toContainText(/Pattern is|Main use|Also here|Gold is your pick|Colour is kind of place/)
    await expect(frame.locator('#labPop [data-g="ps"]')).toHaveCount(0)
    // No two kinds share a badge colour, so colour alone tells them apart at a glance.
    expect(new Set(row.map(r => r.colour)).size).toBe(row.length)
  })

  test(`food and parking stand on the map, a picked kind joins them and shows on the closed key (${width}px)`, async ({ page }, info) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    const at = (label: string) => frame.evaluate(`window.__map.kindsAt(window.__map.PL.find(p => p.label === ${JSON.stringify(label)}))`) as Promise<string[]>
    // SCU Dining's 2025 map: Benson, Sunstream (Library), Fresh Bytes (SCDI), Sidebar (Charney), Cadence (Lucas). Adobe Lodge serves lunch too.
    for (const place of ['Benson', 'Adobe Lodge', 'Library', 'SCDI', 'Charney', 'Lucas']) expect(await at(place), place).toContain('life')
    for (const place of ['Swig', 'Athletic Excellence']) expect(await at(place), place).toEqual([])
    expect(await at('Main Parking')).toEqual(['park'])
    // Lots get a P only on campus.
    const lots = await frame.evaluate(`window.__map.lotSpots().map(([x, y]) => window.__map.inCampus(x, y))`) as boolean[]
    expect(lots.length).toBeGreaterThanOrEqual(4)
    expect(lots.every(Boolean)).toBe(true)
    // Picking Housing in the key adds the house badge to residence halls and to nothing else.
    await frame.locator('#legendBtn').click()
    const housing = frame.locator('#themes [data-th="home"]')
    await housing.click()
    await expect(housing).toHaveAttribute('aria-pressed', 'true')
    expect(await at('Swig')).toEqual(['home'])
    expect(await at('Benson')).toEqual(['life'])
    // Closed, the key still says a filter is on.
    await frame.locator('#legendBtn').click()
    await expect(frame.locator('#themes')).toBeHidden()
    await expect(frame.locator('#legendOn .kb')).toHaveCount(1)
    await expect(frame.locator('#legendBtn')).toHaveAttribute('aria-label', 'Key. Showing: Housing')
    await page.waitForTimeout(600)
    await page.screenshot({ path: info.outputPath(`map-housing-picked-${width}.png`) })
    await frame.locator('#legendBtn').click()
    await housing.click()
    expect(await at('Swig')).toEqual([])
    await expect(frame.locator('#legendOn .kb')).toHaveCount(0)
    // Secondary facilities are represented by the same selected symbol, without a separate pattern.
    await frame.locator('#themes [data-th="office"]').click()
    expect(await at('Heafey')).toContain('office')
    expect(await at('Main Parking')).toEqual(['park', 'office'])
    await expect(frame.locator('#legendBody')).not.toContainText(/Main use|Also here|Pattern is/)
    await frame.locator('#themes [data-th="office"]').click()
    // Events keep their tickets.
    expect(await frame.evaluate('window.__map.MK.style')).toBe('ticket')
    expect((await frame.locator('#legend').boundingBox())!.y).toBeGreaterThanOrEqual(0)
  })

  test(`a route with location off still offers the choices, in paper and a ticket button (${width}px)`, async ({ page }) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    await frame.evaluate(`window.__map.walkTo('Benson')`)
    const note = frame.locator('#meNote')
    await expect(note).toContainText('Location off')
    await expect(note.getByRole('button', { name: 'Use my location' })).toBeVisible()
    const look = await note.evaluate(el => {
      const go = el.querySelector('.nb.go')!, n = getComputedStyle(el), b = getComputedStyle(go), paper = getComputedStyle(el, '::before'), brush = getComputedStyle(go, '::before')
      return { card: n.boxShadow !== 'none' || n.backgroundColor !== 'rgba(0, 0, 0, 0)', boxed: b.borderTopWidth !== '0px' || b.backgroundColor !== 'rgba(0, 0, 0, 0)',
        paper: /mat-torn/.test(paper.maskImage || paper.webkitMaskImage), ticket: /radial-gradient/.test(brush.maskImage || brush.webkitMaskImage) }
    })
    expect(look).toEqual({ card: false, boxed: false, paper: true, ticket: true })
    expect((await note.locator('.nb.go').boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })
}

// Dec 12: symbol colours are spaced by how people see colour. A light badge carries a dark icon, so every icon reads
// at 3:1 or better against its badge, and no two symbols share a colour.
test('every Key symbol has its own colour and an icon that reads on it', async ({ page }) => {
  await open(page, 'map', 390)
  const frame = await mapFrame(page)
  await frame.locator('#legendBtn').click()
  const badges = await frame.locator('#themes .pill.ksym:not([hidden]) .kb:not(.kprint)').evaluateAll(els => els.map(el => { const s = getComputedStyle(el); return { bg: s.backgroundColor, ink: s.color } }))
  expect(badges.length).toBeGreaterThanOrEqual(10)
  expect(new Set(badges.map(b => b.bg)).size, 'no two symbols share a colour').toBe(badges.length)
  const lum = (c: string) => { const v = c.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] }
  for (const b of badges) { const [hi, lo] = [lum(b.bg), lum(b.ink)].sort((x, y) => y - x); expect((hi + .05) / (lo + .05), b.bg).toBeGreaterThanOrEqual(3) }
})

// Dec 12: the OpenStreetMap credit is at the foot of the Key, not printed on the map itself.
test('the map credit lives in the Key', async ({ page }) => {
  await open(page, 'map', 390)
  const frame = await mapFrame(page)
  await expect(frame.locator('.credit')).toHaveCount(0)
  await frame.locator('#legendBtn').click()
  await expect(frame.locator('#legend .lg-credit a[href*="openstreetmap.org/copyright"]')).toBeVisible()
})
