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

// Do not display a disputed off-campus housing label until its coordinates are verified.
test('the map omits the unverified Domicilio label and retains nearby food labels', async ({ page }) => {
  await page.goto('/map/index.html')
  await page.waitForFunction(() => !!(window as unknown as { __map?: object }).__map)
  const names = await page.evaluate(() => {
    const map = (window as unknown as { __map: { D: { poi: [string, number, number, string][] } } }).__map
    return map.D.poi.map(place => place[0])
  })
  expect(names).not.toContain('Domicilio')
  expect(names).toContain('Wrap This')
  expect(names).toContain('Ono Poke Bowl')
})
