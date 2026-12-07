import { expect, test } from '@playwright/test'

// P01/P02 usability findings: similar building names and abbreviations can send a student to the wrong place.
for (const width of [390, 1280]) {
  test(`exact place aliases precede partial matches in the real map (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
    await page.goto('/map/index.html')
    await page.waitForFunction(() => !!(window as unknown as { __map?: object }).__map)
    const search = page.locator('#q'), results = page.locator('#hits button')
    await search.fill('Mission')
    await expect(results.first()).toContainText('Mission Santa Clara de Asís')
    await expect(results.filter({ hasText: 'Mission Gardens' })).toHaveCount(1)
    await search.fill('Mission Gardens')
    await expect(results.first()).toContainText('Mission Gardens')
    await search.fill('SCDI')
    await expect(results.first()).toContainText('Sobrato Campus for Discovery and Innovation')
    await search.fill('')
    await expect(page.locator('#hits')).toBeHidden()
    await expect(results).toHaveCount(0)
    await search.press('Enter')
    await expect(results).toHaveCount(0)
  })
}

for (const width of [390, 1280]) {
  test(`nearby destinations are discoverable without invented map pins (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
    await page.goto('/map/index.html')
    await page.waitForFunction(() => !!(window as unknown as { __map?: object }).__map)
    const search = page.locator('#q')
    await expect(page.locator('#hits')).toBeHidden()
    await search.fill('Pizza My Heart')
    const result = page.locator('#hits button[data-nearby]')
    await expect(result).toHaveCount(1)
    await expect(result).toContainText('700 Bellomy St')
    await expect(result).toContainText('Google Maps')
    await page.evaluate(() => {
      const w = window as unknown as { open: (url: string) => null; lastNearbyUrl?: string }
      w.open = (url: string) => { w.lastNearbyUrl = url; return null }
    })
    await result.click()
    const opened = await page.evaluate(() => (window as unknown as { lastNearbyUrl: string }).lastNearbyUrl)
    expect(new URL(opened).searchParams.get('query')).toBe('Pizza My Heart 700 Bellomy St, Santa Clara, CA')
    await search.fill('The Hut')
    await expect(result).toContainText('3200 The Alameda')
    await search.fill('Domicilio')
    await expect(result).toContainText('431 El Camino Real')
    const labels = await page.evaluate(() => {
      const map = (window as unknown as { __map: { LB: { t: string[]; base: number; prio: number; poi?: string }[] } }).__map
      return map.LB.filter(l => l.poi).map(l => ({ name: l.t.join(' '), base: l.base, prio: l.prio }))
    })
    expect(labels.some(l => l.name === 'Domicilio' || l.name === 'Pizza My Heart' || l.name === 'The Hut')).toBe(false)
    const coffee = labels.find(l => l.name === 'Voyager Craft Coffee')!
    const housing = labels.find(l => l.name === 'ORLO Apartments')!
    expect(coffee.prio).toBeGreaterThan(housing.prio)
    expect(coffee.base).toBeLessThan(housing.base)
    await search.fill('')
    await expect(page.locator('#hits')).toBeHidden()
  })
}
