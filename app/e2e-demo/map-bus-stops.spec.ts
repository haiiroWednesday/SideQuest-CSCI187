import { expect, test } from '@playwright/test'

for (const width of [390, 1280]) {
  test(`commuters can find separate boarding points and see honest walking estimates (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/map/index.html?embed=1')
    await page.waitForFunction(() => (window as any).__map?.BUS?.length > 0)
    const m = await page.evaluate(() => {
      const map = (window as any).__map
      return { count: map.BUS.length, ids: new Set(map.BUS.map((b: any) => b.id)).size,
        franklin: map.busSearch('Lafayette and Franklin').map((b: any) => b.direction),
        near: map.nearBus(map.PL.find((p: any) => p.label === 'Heafey')).slice(0, 3).map((o: any) => o.b.id),
        alviso: map.busApproach(map.BUS.find((b: any) => b.code === '61473')) }
    })
    expect(m.count).toBeGreaterThanOrEqual(14)
    expect(m.ids).toBe(m.count)
    expect(m.franklin.sort()).toEqual(['Northbound', 'Southbound'])
    expect(m.near).toHaveLength(3)
    expect(m.alviso.gap).toBeLessThan(25)
    const visible = () => page.evaluate(() => (window as any).__map.visibleBusStops().map((stop: any) => stop.id))
    expect(await visible()).toEqual([])
    await page.locator('#legendBtn').click()
    await page.locator('#themes [data-th="bus"]').click()
    await expect(page.locator('#themes [data-th="bus"]')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('VTA bus stops ·', { exact: false })).toBeVisible()
    await expect(page.locator('button[data-bus]')).toHaveCount(m.count)
    expect(await visible()).toHaveLength(m.count)
    await page.locator('#themes [data-th="bus"]').click()
    await expect(page.locator('#themes [data-th="bus"]')).toHaveAttribute('aria-pressed', 'false')
    expect(await visible()).toEqual([])
    await page.locator('#legendBtn').click()
    await page.locator('#q').fill('Lafayette')
    await expect(page.locator('#hits button[data-bus]')).toHaveCount(0)
    await page.locator('#q').fill('Lafayette and Franklin')
    await expect(page.locator('#hits button[data-bus]')).toHaveCount(2)
    await page.locator('#hits button[data-bus]').filter({ hasText: 'Southbound' }).click()
    await expect(page.getByRole('heading', { name: 'Lafayette & Franklin' })).toBeVisible()
    await expect(page.getByText('Southbound · Stop 60462')).toBeVisible()
    expect(await visible()).toEqual([await page.evaluate(() => (window as any).__map.S.bus.id)])
    await expect(page.getByRole('link', { name: 'Walking directions' })).toHaveAttribute('href', /destination=37\./)
    await page.locator('#busClose').click()
    expect(await visible()).toEqual([])
    await page.locator('#q').fill('Heafey')
    await page.locator('#hits button').first().click()
    await expect(page.locator('.nearby-bus')).toHaveCount(0)
    await expect(page.locator('#panel')).not.toContainText(/bus stops|VTA/i)
    expect(await visible()).toEqual([])
    await page.locator('#tkClose').click()
    await page.locator('#legendBtn').click()
    await page.locator('#themes [data-th="bus"]').click()
    await page.locator('#legendBtn').click()
    await page.locator('#q').fill('Heafey')
    await page.locator('#hits button').first().click()
    await page.locator('.nearby-bus summary').click()
    await expect(page.locator('.nearby-bus .bus-note')).toHaveCount(0)
    for (const stop of await page.locator('.nearby-bus button small').all()) {
      await expect(stop).toContainText(/\d+ m straight line · Routes /)
    }
    await expect(page.locator('.nearby-bus button')).toHaveCount(3)
    await page.locator('.nearby-bus button').first().click()
    await expect(page.getByRole('link', { name: 'VTA service alerts' })).toBeVisible()
    await page.evaluate(() => {
      const map = (window as any).__map
      map.selectBus(map.BUS.find((b: any) => b.code === '61473'), map.PL.find((p: any) => p.label === 'Heafey'))
    })
    await page.getByRole('button', { name: 'Preview campus approach' }).click()
    await expect(page.getByText(/connection to the boarding point is unverified/)).toBeVisible()
    expect(await page.evaluate(() => (window as any).__map.S.route?.pts.length ?? 0)).toBeGreaterThan(0)
    await page.evaluate(() => {
      const map = (window as any).__map
      map.selectBus(map.BUS.find((b: any) => b.code === '65788'), map.PL.find((p: any) => p.label === 'Heafey'))
    })
    await expect(page.getByText(/Reported closed until further notice/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Preview campus approach' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Walking directions' })).toHaveCount(0)
  })
}

test('the map still loads when the bus snapshot is unavailable', async ({ page }) => {
  await page.route('**/map/bus-stops.json', route => route.abort())
  await page.goto('/map/index.html')
  await page.waitForFunction(() => !!(window as any).__map)
  expect(await page.evaluate(() => (window as any).__map.BUS.length)).toBe(0)
  await expect(page.locator('#q')).toBeVisible()
  await expect(page.locator('#themes [data-th="bus"]')).toHaveCount(0)
})
