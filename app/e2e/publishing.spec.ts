import { expect, test } from '@playwright/test'

const production = 'http://127.0.0.1:5177'

test('home-screen manifest and current icons load through the production server', async ({ page }) => {
  await page.goto(production + '/')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest')
  const response = await page.request.get(production + '/manifest.webmanifest')
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('application/manifest+json')
  const manifest = await response.json()
  expect(manifest.start_url).toBe('/#discover')
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons).toHaveLength(4)
  for (const icon of manifest.icons) {
    const image = await page.evaluate(async (src: string) => {
      const img = new Image()
      img.src = src
      await img.decode()
      return { width: img.naturalWidth, height: img.naturalHeight }
    }, icon.src)
    expect(image.width + 'x' + image.height).toBe(icon.sizes)
  }
  // Automatic registration is disabled for test browsers unless explicitly requested.
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0)
})

test('installed worker preserves other caches, excludes live data and serves its offline retry', async ({ page, context }) => {
  await page.goto(production + '/')
  await page.evaluate(async () => {
    const other = await caches.open('unrelated-test-cache')
    await other.put('/unrelated-test-entry', new Response('keep'))
    await caches.open('sq-shell-v1')
  })
  await page.goto(production + '/?sw-test#discover')
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), {
    timeout: 15_000,
  }).toBe(true)

  const initial = await page.evaluate(() => caches.keys())
  expect(initial).toContain('unrelated-test-cache')
  expect(initial).toContain('sq-shell-v2')
  expect(initial).not.toContain('sq-shell-v1')

  await page.evaluate(async () => {
    await fetch('/api/auth/status')
    await fetch('/icons/bird-192.png?fixture=variant')
  })
  const keys = await page.evaluate(async () =>
    (await (await caches.open('sq-shell-v2')).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search))
  expect(keys).toContain('/offline.html')
  expect(keys).toContain('/offline.js')
  expect(keys.some(k => k.startsWith('/api/') || k === '/index.html' || k === '/' || k.includes('?'))).toBe(false)

  try {
    await context.setOffline(true)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible()
    await expect(page.locator('#root')).toHaveCount(0)
    const resources = await page.evaluate(async () => Promise.all([
      '/offline.js', '/fonts/instrument-serif-latin-400-normal.woff2',
      '/fonts/urbanist-latin-wght-normal.woff2',
    ].map(async path => (await fetch(path)).ok)))
    expect(resources).toEqual([true, true, true])
    expect(await page.evaluate(async () => {
      try { await fetch('/api/auth/status'); return false } catch { return true }
    })).toBe(true)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('#root')).toBeVisible({ timeout: 15_000 })
  expect(await page.evaluate(async () => await (await (await caches.open('unrelated-test-cache')).match('/unrelated-test-entry'))?.text())).toBe('keep')
})
