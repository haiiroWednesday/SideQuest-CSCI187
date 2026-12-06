import { expect, test } from '@playwright/test'

test('map routing distinguishes a named transit center from other boarding stops', async ({ page }) => {
  await page.goto('/map/index.html')
  await page.waitForFunction(() => !!(window as any).__map)
  const route = (location: string) => page.evaluate(name => {
    const m = (window as any).__map
    m.walkTo(name)
    return m.WALK.place?.label ?? null
  }, location)
  for (const stop of ['VTA Benton & Alviso', 'VTA Lafayette & Franklin', 'Benton & Sherman bus station', 'Lafayette & Market transit stop', 'Police station']) {
    expect(await route(stop)).toBeNull()
    await expect(page.locator('#meNote')).toContainText("Can't find")
  }
  expect(await route('Santa Clara Transit Center, Bay 7')).toBe('Caltrain')
  await expect(page.locator('#meNote')).toContainText('Santa Clara')
})
