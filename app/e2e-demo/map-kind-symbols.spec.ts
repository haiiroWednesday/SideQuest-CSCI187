import { expect, test, type Frame, type Page } from '@playwright/test'
import { open } from './helpers'

// Dec 6: the map's filter row is a row of symbols in coloured badges (round, square for parking), each with a short
// name, the way a campus or park brochure marks things. Food and parking badges also stand on the map where those are,
// and picking a kind puts its badge on its buildings. Event tickets are unchanged. The "Location off" note is torn
// paper with the app's brush, not a white card with boxed buttons.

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
  sport: ['Athletics', 'Athletics'], office: ['Offices', 'Offices'], park: ['Parking', 'Parking'], gnr: ['All-gender restrooms', 'Restrooms'], open: ['Open now', 'Open now'] } as const

for (const width of [390, 1280]) {
  test(`every filter is a symbol badge with its name (${width}px)`, async ({ page }, info) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: info.outputPath(`map-kind-symbols-${width}.png`) })
    const row = await frame.locator('#themes [data-th]').evaluateAll(els => els.map(el => {
      const badge = el.querySelector('.kb'), r = el.getBoundingClientRect(), b = badge?.getBoundingClientRect()
      return { th: (el as HTMLElement).dataset.th!, label: el.getAttribute('aria-label'), text: el.textContent!.trim(), paths: badge?.querySelectorAll('svg path').length ?? 0,
        square: badge?.classList.contains('sq') ?? false, colour: badge ? getComputedStyle(badge).backgroundColor : '', top: Math.round(r.top), w: r.width, h: r.height, badge: b ? Math.round(b.width) : 0 }
    }))
    expect(row.map(r => r.th)).toEqual(Object.keys(NAMES))
    for (const r of row) {
      const [full, short] = NAMES[r.th as keyof typeof NAMES]
      expect(r.label, r.th).toBe(full)
      expect(r.text, r.th).toBe(short)
      // The short name is part of the full one, so what a screen reader says contains what is on screen.
      expect(full.toLowerCase()).toContain(short.replace(' & ', ' and student ').toLowerCase().split(' and ')[0])
      expect(r.paths, `${r.th} has a drawn symbol`).toBeGreaterThan(0)
      expect(r.badge, r.th).toBeGreaterThanOrEqual(28)
      expect(r.colour, r.th).not.toBe('rgba(0, 0, 0, 0)')
      expect(Math.min(r.w, r.h), `${r.th} tap target`).toBeGreaterThanOrEqual(44)
      expect(r.square, r.th).toBe(r.th === 'park')
    }
    // No two kinds share a badge colour, so colour alone tells them apart at a glance.
    expect(new Set(row.map(r => r.colour)).size).toBe(row.length)
    // One row. On a laptop all nine fit; on a phone at least five show before scrolling (two and a half did as tags).
    expect(new Set(row.map(r => r.top)).size).toBe(1)
    const shown = await frame.locator('#themes [data-th]').evaluateAll(els => els.filter(el => el.getBoundingClientRect().right <= innerWidth).length)
    expect(shown).toBeGreaterThanOrEqual(width < 700 ? 5 : 9)
  })

  test(`food and parking stand on the map, a picked kind joins them, tickets stay (${width}px)`, async ({ page }, info) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    const at = (label: string) => frame.evaluate(`window.__map.kindsAt(window.__map.PL.find(p => p.label === ${JSON.stringify(label)}))`) as Promise<string[]>
    // SCU Dining's spots: Benson, Adobe Lodge, Sunstream (Library), Fresh Bytes (SCDI), Sidebar (Charney).
    for (const place of ['Benson', 'Adobe Lodge', 'Library', 'SCDI', 'Charney']) expect(await at(place), place).toContain('life')
    expect(await at('Swig')).toEqual([])
    expect(await at('Main Parking')).toEqual(['park'])
    // Lots get a P only on campus.
    const lots = await frame.evaluate(`window.__map.lotSpots().map(([x, y]) => window.__map.inCampus(x, y))`) as boolean[]
    expect(lots.length).toBeGreaterThanOrEqual(4)
    expect(lots.every(Boolean)).toBe(true)
    // Picking Housing adds the house badge to residence halls and to nothing else.
    const housing = frame.locator('#themes [data-th="home"]')
    await housing.click()
    await expect(housing).toHaveAttribute('aria-pressed', 'true')
    expect(await at('Swig')).toEqual(['home'])
    expect(await at('Benson')).toEqual(['life'])
    await page.waitForTimeout(600)
    await page.screenshot({ path: info.outputPath(`map-housing-picked-${width}.png`) })
    await housing.click()
    expect(await at('Swig')).toEqual([])
    // Events keep their tickets.
    expect(await frame.evaluate('window.__map.MK.style')).toBe('ticket')
    // The key names the two badges that are always on the map, and stays inside the map when open.
    await frame.locator('#legendBtn').click()
    const key = frame.locator('#legend')
    await expect(key).toContainText('Places to eat')
    await expect(key).toContainText('Parking')
    expect((await key.boundingBox())!.y).toBeGreaterThanOrEqual(0)
  })

  test(`the location note is paper and brush, not a boxed card (${width}px)`, async ({ page }) => {
    await open(page, 'map', width)
    const frame = await mapFrame(page)
    const note = frame.locator('#meNote')
    await expect(note).toContainText('Location off')
    const look = await note.evaluate(el => {
      const go = el.querySelector('.nb.go')!, n = getComputedStyle(el), b = getComputedStyle(go), paper = getComputedStyle(el, '::before'), brush = getComputedStyle(go, '::before')
      return { card: n.boxShadow !== 'none' || n.backgroundColor !== 'rgba(0, 0, 0, 0)', boxed: b.borderTopWidth !== '0px' || b.backgroundColor !== 'rgba(0, 0, 0, 0)',
        paper: /mat-torn/.test(paper.maskImage || paper.webkitMaskImage), brush: /mat-brush/.test(brush.maskImage || brush.webkitMaskImage) }
    })
    expect(look).toEqual({ card: false, boxed: false, paper: true, brush: true })
    expect((await note.locator('.nb.go').boundingBox())!.height).toBeGreaterThanOrEqual(44)
  })
}
