import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Cyn (Nov 30): clicking the SideQuest logo reloads the page and opens Discover, from any screen.
for (const width of [390, 1280]) {
  test(`the logo reloads the page onto Discover (${width}px)`, async ({ page }) => {
    await open(page, 'schedule', width)
    await page.evaluate(() => { (window as unknown as { sqMark: number }).sqMark = 1 })
    await page.locator('.sq-brand').click()
    await page.waitForLoadState('load')
    await expect(page).toHaveURL(/#discover$/)
    expect(await page.evaluate(() => (window as unknown as { sqMark?: number }).sqMark)).toBeUndefined()
    await expect(page.getByRole('heading', { name: 'Events', level: 1 })).toBeVisible()
    // Clicking it again while already on Discover still reloads.
    await page.evaluate(() => { (window as unknown as { sqMark: number }).sqMark = 2 })
    await page.locator('.sq-brand').click()
    await page.waitForLoadState('load')
    expect(await page.evaluate(() => (window as unknown as { sqMark?: number }).sqMark)).toBeUndefined()
  })
}
