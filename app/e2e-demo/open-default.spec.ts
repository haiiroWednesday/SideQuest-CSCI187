import { expect, test } from '@playwright/test'

// The designed look opens a ticket in place even when no layout was ever saved (Nov 28). The review build
// used to save "flip-down" itself, so the live app, which saves nothing, fell back to the old side panel
// and showed its close button as a stretched disc. Here the saved layout is removed before the app starts.
for (const width of [390, 1280]) {
  test(`with nothing saved, a ticket opens in place with a round close button (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
    await page.addInitScript(() => {
      try {
        sessionStorage.setItem('sidequest.setup.later.v2:device', '1')
        // Tell the review build its own pick is already made, then take the saved layout away.
        localStorage.setItem('sidequest.demo-layout-pick', 'flip-down')
        localStorage.removeItem('sidequest.discover-layout.v1')
      } catch { /* no storage */ }
    })
    await page.goto('/demo.html#discover')
    await page.locator('.sq-stub').first().waitFor()
    expect(await page.evaluate(() => localStorage.getItem('sidequest.discover-layout.v1'))).toBeNull()
    await page.getByRole('button', { name: /^View details for Nourish Nights/ }).first().click()
    await expect(page.locator('#sq-detail-title')).toHaveText('Nourish Nights')
    await expect(page.locator('.sq-flip')).toHaveCount(1)
    const close = page.getByRole('button', { name: 'Close details' })
    await expect(close).toBeVisible()
    await expect.poll(async () => { const b = (await close.boundingBox())!; return Math.abs(b.width - b.height) }).toBeLessThan(3)
    expect((await close.boundingBox())!.width).toBeLessThan(60)
  })
}
