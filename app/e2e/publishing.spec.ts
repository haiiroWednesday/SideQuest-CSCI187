import { expect, test } from '@playwright/test'

test('production install shell recovers from offline without caching the event API', async ({ page, context }) => {
  const origin = 'http://127.0.0.1:5177'
  await page.goto(origin + '/?sw-test#discover')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  const manifest = await (await page.request.get(origin + '/manifest.webmanifest')).json()
  expect(manifest).toMatchObject({ id: '/', start_url: '/#discover', display: 'standalone' })
  for (const icon of manifest.icons) {
    const dimensions = await page.evaluate(async (src: string) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image.naturalWidth + 'x' + image.naturalHeight
    }, icon.src)
    expect(dimensions).toBe(icon.sizes)
  }
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 20_000 }).toBe(true)
  expect(await page.evaluate(async () => (await fetch('/api/events', { cache: 'no-store' })).ok)).toBe(true)
  const paths = await page.evaluate(async () => {
    const keys = (await caches.keys()).filter(key => key.startsWith('sq-shell-v'))
    return (await Promise.all(keys.map(async key => (await (await caches.open(key)).keys()).map(req => new URL(req.url).pathname)))).flat()
  })
  expect(paths).toContain('/offline.html')
  expect(paths).toContain('/offline.js')
  expect(paths.some(path => path.startsWith('/api/') || path === '/')).toBe(false)
  try {
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()
    expect(await page.evaluate(async () => (await fetch('/offline.js')).ok)).toBe(true)
    await context.setOffline(false)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: "You're offline" })).toHaveCount(0)
    await expect(page.getByRole('navigation', { name: 'SideQuest primary' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
