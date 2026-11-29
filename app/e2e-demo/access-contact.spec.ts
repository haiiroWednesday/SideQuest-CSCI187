import { expect, test } from '@playwright/test'
import { noSidewaysScroll, open } from './helpers'

for (const width of [390, 1280]) {
  test(`ordinary posting does not require the retired policy (${width}px)`, async ({ page }) => {
    await open(page, 'post', width)
    const main = page.locator('main')
    await expect(main.getByLabel('Organizer', { exact: true })).toHaveCount(0)
    await expect(main.getByLabel('Contact', { exact: true })).toHaveCount(0)
    await expect(main.getByLabel('Room or space is confirmed')).toHaveCount(0)
    await expect(main.getByTestId('access-statement')).toHaveCount(0)
    await main.getByLabel('Event name').fill('Library Open House')
    await main.getByLabel('Host name').fill('University Library')
    await main.getByLabel('Description').fill('Tours of the new reading rooms.')
    await main.getByLabel('Location').fill('Learning Commons')
    await page.getByRole('button', { name: /Post event/ }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Posted' })).toBeVisible()
    await noSidewaysScroll(page)
  })
}
