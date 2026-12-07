import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Setup asks whenever the week has no busy time and no Google Calendar (Dec 5; Nov 28 asked once per device).
// "Not now" puts it off until the page loads again: a reload asks again while the week is still empty (Dec 5).
// 'setup' as the route name tells the helper to leave the "already answered" mark off.
const firstOpen = async (page: import('@playwright/test').Page, width: number) => {
  await open(page, 'setup', width)
  await page.evaluate(() => { location.hash = '#discover' })
}

for (const width of [390, 1280]) {
  test(`with no busy time it asks, and "Not now" puts it off until a reload (${width}px)`, async ({ page, context }) => {
    await firstOpen(page, width)
    const sheet = page.getByRole('dialog', { name: 'When are you busy?' })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Add busy time' })).toBeFocused()
    const skip = await sheet.getByRole('button', { name: 'Not now' }).boundingBox()
    const add = await sheet.getByRole('button', { name: 'Add busy time' }).boundingBox()
    expect(skip).not.toBeNull()
    expect(add).not.toBeNull()
    expect(Math.abs((skip!.x + skip!.width / 2) - (add!.x + add!.width / 2))).toBeLessThanOrEqual(2)
    await sheet.getByRole('button', { name: 'Not now' }).click()
    await expect(sheet).toHaveCount(0)
    // Discover is right there under it: the list of events.
    await expect(page.locator('.sq-stub').first()).toBeVisible()
    // Moving around the app does not bring it back.
    await page.evaluate(() => { location.hash = '#map' }); await page.evaluate(() => { location.hash = '#discover' })
    await expect(page.locator('.sq-stub').first()).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'When are you busy?' })).toHaveCount(0)
    // A reload with the week still empty reminds her again.
    await page.reload()
    await expect(page.getByRole('dialog', { name: 'When are you busy?' })).toBeVisible()
    // A new tab with the week still empty asks again (it used to stay away for good).
    const tab = await context.newPage()
    await firstOpen(tab, width)
    await expect(tab.getByRole('dialog', { name: 'When are you busy?' })).toBeVisible()
  })
}

test('"Add busy time" opens the week in My Schedule, and Escape counts as Not now', async ({ page }) => {
  await firstOpen(page, 390)
  await page.getByRole('dialog', { name: 'When are you busy?' }).getByRole('button', { name: 'Add busy time' }).click()
  await expect(page).toHaveURL(/#schedule$/)
  await expect(page.locator('.sq-schedule-week .sq-week')).toBeVisible()
  await page.evaluate(() => { sessionStorage.removeItem('sidequest.setup.later.v2:device'); location.hash = '#discover'; location.reload() })
  const again = page.getByRole('dialog', { name: 'When are you busy?' })
  await expect(again).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(again).toHaveCount(0)
})

test('it does not ask someone who already has busy time', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/demo.html?google#discover')
  await expect(page.locator('.sq-stub').first()).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'When are you busy?' })).toHaveCount(0)
})

for (const width of [390, 1280]) {
  test(`setup makes its promises before it asks, and offers Google Calendar when it can (${width}px)`, async ({ page }, info) => {
    await firstOpen(page, width)
    const sheet = page.getByRole('dialog', { name: 'When are you busy?' })
    await expect(sheet).toContainText('SideQuest saves the times only, not what you’re doing.')
    // The promise is shown being kept: the reason is crossed out and only the time stays.
    await expect(sheet.locator('.sq-setup-said s')).toHaveText('Chem lab')
    await expect(sheet.locator('.sq-setup-block')).toHaveText('Busy 2–4pm')
    await expect(sheet.getByRole('button', { name: 'Connect Google Calendar' })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`setup-promises-${width}.png`) })

    // With Google on offer (?gsetup in the review build) it is the first answer, with its own promise.
    await page.evaluate(() => { sessionStorage.removeItem('sidequest.setup.later.v2:device') })
    await page.goto('/demo.html?gsetup#discover')
    const offered = page.getByRole('dialog', { name: 'When are you busy?' })
    await expect(offered).toContainText('Google Calendar access is read-only. SideQuest can’t add or change events.')
    const google = offered.getByRole('button', { name: 'Connect Google Calendar' })
    await expect(google).toBeVisible()
    expect((await google.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await google.click()
    // The stand-in lands on My Schedule with Google's busy time in the week, and with busy time setup stays away,
    // a reload included.
    await expect(page).toHaveURL(/\?google#schedule$/)
    await expect(page.locator('.sq-week-grid')).toBeVisible()
    await page.goto('/demo.html?google#discover')
    await expect(page.locator('.sq-stub').first()).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'When are you busy?' })).toHaveCount(0)
  })
}
