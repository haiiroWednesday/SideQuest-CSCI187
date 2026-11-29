import { expect, test } from '@playwright/test'
import { open } from './helpers'

// After posting, a first-time host lands on their new event, not on the one-time busy-time question (Nov 29).
test('a first-time host who posts sees the event, not the busy-time question over it', async ({ page }) => {
  // 'setup' leaves the first-run question unanswered.
  await open(page, 'setup', 390)
  await page.goto('/demo.html#post')
  const main = page.locator('main')
  await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
  await main.getByLabel('Host name').fill('Art Club')
  await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
  await main.getByLabel('Location').fill('Mission Gardens')
  await page.getByRole('button', { name: /Post event/ }).click()
  await expect(page.locator('.sq-sticker-card').getByRole('heading', { name: 'Moonlight Sketch Walk' })).toBeVisible()
  await page.clock.runFor(2000)
  await expect(page.getByRole('heading', { name: 'When are you busy?' })).toHaveCount(0)
})

