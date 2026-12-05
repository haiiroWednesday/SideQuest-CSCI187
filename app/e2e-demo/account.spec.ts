import { expect, test } from '@playwright/test'

// The account panel (Nov 28): your picture in the header opens one panel with everything about your
// account. Signing in and out moved here from the tabs, and Someday is put away for now.
const open = async (page: import('@playwright/test').Page, width: number, query = '') => {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
  await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
  await page.goto(`/demo.html${query}#discover`)
  await page.locator('.sq-stub').first().waitFor()
}

for (const width of [390, 1280]) {
  test(`the tabs no longer hold Sign in or Someday, and your picture opens the panel (${width}px)`, async ({ page }, info) => {
    await open(page, width, '?login')
    const tabs = page.getByRole('navigation', { name: 'SideQuest primary' })
    await expect(tabs.getByText('Sign in')).toHaveCount(0)
    await expect(tabs.getByText('Sign out')).toHaveCount(0)
    await expect(tabs.locator('.sq-tab-someday')).toBeHidden()
    const button = page.getByRole('button', { name: 'Account', exact: true })
    const box = (await button.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await button.click()
    const panel = page.getByRole('dialog', { name: 'Account' })
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('link', { name: 'Sign in' })).toBeVisible()
    await expect(panel.getByRole('link', { name: 'Busy times' })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Sign out' })).toHaveCount(0)
    for (const target of await panel.locator('a, button').all()) {
      const b = (await target.boundingBox())!
      expect(Math.min(b.width, b.height), await target.innerText()).toBeGreaterThanOrEqual(44)
    }
    await page.screenshot({ path: info.outputPath(`account-open-${width}.png`) })
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(button).toBeFocused()
  })

  test(`choose a figure or your own photo, and it stays after a reload (${width}px)`, async ({ page }, info) => {
    await open(page, width)
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    const panel = page.getByRole('dialog', { name: 'Account' })
    await panel.getByRole('button', { name: 'Change picture' }).click()
    const figures = panel.getByRole('radiogroup', { name: 'Profile picture' }).getByRole('radio')
    await expect(figures).toHaveCount(12)
    await expect(panel.getByRole('radio', { name: 'Gold hummingbird' })).toBeChecked()
    // Cyn's hummingbird kit: the open panel shows the hover loop, the header and the choices a still.
    await expect(panel.locator('.sq-acct-top .sq-av-bird img')).toHaveAttribute('src', /loop/)
    await expect(page.locator('.sq-acct-btn .sq-av-bird img')).not.toHaveAttribute('src', /loop/)
    for (const coat of ['Rose', 'Green', 'Lilac']) await expect(panel.getByRole('radio', { name: `${coat} hummingbird` })).toBeVisible()
    for (const figure of await figures.all()) {
      const b = (await figure.boundingBox())!
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
    }
    await panel.getByRole('radio', { name: 'Cloud' }).click()
    await expect(panel.getByRole('radio', { name: 'Cloud' })).toBeChecked()
    await expect(page.locator('.sq-acct-btn .sq-av-cloud')).toBeVisible()
    await page.screenshot({ path: info.outputPath(`account-figures-${width}.png`) })

    // Any real image will do: a picture of the logo stands in for a photo from the camera roll.
    const photo = await page.locator('.sq-brand img').screenshot()
    await panel.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: photo })
    await expect(page.locator('.sq-acct-btn .sq-av-photo img')).toBeVisible()
    await expect(figures.and(page.locator('[aria-checked=true]'))).toHaveCount(0)

    await panel.locator('input[type=file]').setInputFiles({ name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
    await expect(panel.getByRole('alert')).toHaveText('That file could not be used. Choose a JPEG or PNG image.')
    await expect(page.locator('.sq-acct-btn .sq-av-photo img')).toBeVisible()

    await page.reload()
    await page.locator('.sq-stub').first().waitFor()
    await expect(page.locator('.sq-acct-btn .sq-av-photo img')).toBeVisible()
  })

  test(`sign in from the panel, see your email there, and sign out (${width}px)`, async ({ page }, info) => {
    await open(page, width, '?login')
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('dialog').getByRole('link', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
    await page.getByLabel('SCU email address').fill('CJiao@scu.edu')
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.getByLabel('Verification code', { exact: true }).fill('123456')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(page).toHaveURL(/#discover$/)
    const setup = page.getByRole('dialog', { name: 'When are you busy?' })
    if (await setup.waitFor({ timeout: 5000 }).then(() => true, () => false)) await setup.getByRole('button', { name: 'Not now' }).click()
    await page.getByRole('button', { name: 'Account, signed in as cjiao@scu.edu' }).click()
    const panel = page.getByRole('dialog', { name: 'cjiao@scu.edu' })
    await expect(panel.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`account-signed-in-${width}.png`) })
    await panel.getByRole('button', { name: 'Sign out' }).click()
    await expect(panel).toHaveCount(0)
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Account' }).getByRole('link', { name: 'Sign in' })).toBeVisible()
  })

  test(`My Schedule has no Someday link, and the page still opens by its address (${width}px)`, async ({ page }) => {
    await open(page, width)
    await page.goto('/demo.html#schedule')
    await expect(page.getByRole('heading', { name: 'My Schedule' })).toBeVisible()
    await expect(page.getByRole('link', { name: /Someday/ })).toHaveCount(0)
    await page.goto('/demo.html#someday')
    await expect(page.getByRole('heading', { name: 'Someday', exact: true })).toBeVisible()
  })
}
