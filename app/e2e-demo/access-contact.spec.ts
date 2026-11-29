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
    // Since Nov 29 a new post opens in full on Discover, with a short toast (hidden in screenshots, so checked by element).
    await expect(page.locator('.sq-toast[role=status]', { hasText: 'Your event is posted.' })).toHaveCount(1)
    await expect(page).toHaveURL(/#discover\/events$/)
    const ticket = page.locator('.sq-sticker-card')
    await expect(ticket.getByRole('heading', { name: 'Library Open House' })).toBeVisible()
    await expect(ticket.getByText('University Library')).toBeVisible()
    await expect(ticket.locator('.sq-quiet-access')).toHaveCount(0)
    // What was saved: one row with the posted fields and no retired policy fields.
    const saved = await page.evaluate(() => (JSON.parse(localStorage.getItem('sidequest.local-catalog.v1') ?? '[]') as Record<string, unknown>[])
      .filter(row => row.title === 'Library Open House'))
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ host_name: 'University Library', location: 'Learning Commons', description: 'Tours of the new reading rooms.' })
    expect(saved[0].organizer ?? null).toBeNull()
    expect(saved[0].contact ?? null).toBeNull()
    await noSidewaysScroll(page)
  })
}
