import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Nov 29: hosts never pick a category, so the Post form shows where students will find the event, live.
for (const width of [390, 1280]) test(`post: shows where the event will be listed while the host types (${width}px)`, async ({ page }, info) => {
  await open(page, 'post', width)
  const main = page.locator('main')
  const listed = main.locator('.sq-post-listed')
  await expect(listed).toHaveCount(0)
  await main.getByLabel('Event name').pressSequentially('its me')
  await expect(listed).toContainText('Listed under')
  await expect(listed).toContainText('Other')
  await expect(listed).toContainText('No clear match in the name or host.')
  await main.getByLabel('Host name').pressSequentially('Photography Club')
  await expect(listed).toContainText('Arts & performance')
  await main.getByLabel('Event name').fill('Pizza night')
  await expect(listed).toContainText('Food & social')
  await listed.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath(`listed-${width}.png`) })
  await page.screenshot({ path: `/tmp/listed-${width}.png` })
})
