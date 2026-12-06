import { expect, test } from '@playwright/test'

// The sign-in screen (Nov 28): one centred column, one step at a time, the Mission drawing at the foot of the page.
// ?login gives the review build a stand-in server: any @scu.edu address gets "a code", and 123456 signs in.
const openLogin = async (page: import('@playwright/test').Page, width: number) => {
  await page.setViewportSize({ width, height: width < 700 ? 844 : 800 })
  await page.goto('/demo.html?login&google#login')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
}

for (const width of [390, 1280]) {
  test(`sign in: email, a wrong code, the right code, then signed in (${width}px)`, async ({ page }, info) => {
    await openLogin(page, width)
    const form = page.locator('.sq-login-form')
    // Centred: the column's middle is the page's middle.
    const box = (await form.boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2)
    // Nothing is cut off sideways, and on a phone the whole first step fits without scrolling.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    if (width < 700) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1)
    // The drawing stands under the form and never under the words: its scene clips it, and starts below the form.
    const scene = (await page.locator('.sq-login-scene').boundingBox())!
    expect(scene.y).toBeGreaterThanOrEqual(box.y + box.height)
    // The church door is on the page's centre line (Nov 29: it drifted left when zoomed out).
    const art = (await page.locator('.sq-login-mission').boundingBox())!
    expect(Math.abs(art.x + art.width * .513 - width / 2)).toBeLessThan(2)
    // On a laptop the drawing hangs from the top of its space, so the tower, cross and palms show whole. The fountain at
    // the bottom may run off the window (Cyn, Dec 5: "the fountain, you can cut it up, it's fine ... make sure it's the full view").
    if (width >= 700) expect(art.y).toBeGreaterThanOrEqual(scene.y - 1)
    // On a phone the sky meets the tab bar with no strip of plain paper, and the drawing stands on the bar.
    if (width < 700) {
      const bar = (await page.locator('.sq-nav').boundingBox())!
      expect(scene.y + scene.height).toBeGreaterThanOrEqual(bar.y)
      expect(Math.abs(art.y + art.height - bar.y)).toBeLessThan(3)
    }
    await page.screenshot({ path: info.outputPath(`login-email-${width}.png`) })

    await page.getByLabel('SCU email address').fill('cjiao@gmail.com')
    await page.getByRole('button', { name: 'Send code' }).click()
    await expect(page.getByRole('alert')).toHaveText('Enter a valid @scu.edu email address.')
    await page.getByLabel('SCU email address').fill('cjiao@scu.edu')
    await page.getByRole('button', { name: 'Send code' }).click()

    await expect(page.getByRole('heading', { name: 'Enter verification code' })).toBeVisible()
    await expect(page.getByLabel('Verification code', { exact: true })).toBeFocused()
    await expect(form).toContainText('We sent a 6-digit code to cjiao@scu.edu.')
    await expect(page.getByRole('button', { name: /Resend code in \d+s/ })).toBeDisabled()
    await page.getByLabel('Verification code', { exact: true }).fill('111111')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Incorrect or expired code')
    await page.screenshot({ path: info.outputPath(`login-wrong-code-${width}.png`) })

    await page.getByLabel('Verification code', { exact: true }).fill('123456')
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(page).toHaveURL(/#discover$/)
    const setup = page.getByRole('dialog', { name: 'When are you busy?' })
    if (await setup.waitFor({ timeout: 5000 }).then(() => true, () => false)) await setup.getByRole('button', { name: 'Not now' }).click()
    // Signing out lives in the account panel (your picture, top right), with the email you used.
    await page.getByRole('button', { name: 'Account, signed in as cjiao@scu.edu' }).click()
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Sign out' })).toBeVisible()
  })

  test(`sign in: every tap target is finger sized and "Not now" goes back to events (${width}px)`, async ({ page }) => {
    await openLogin(page, width)
    for (const target of await page.locator('.sq-login-form :is(input, button, a)').all()) {
      const b = (await target.boundingBox())!
      expect(b.height, await target.evaluate(e => e.outerHTML.slice(0, 60))).toBeGreaterThanOrEqual(44)
    }
    await page.getByRole('link', { name: 'Not now' }).click()
    await expect(page).toHaveURL(/#discover$/)
    await expect(page.locator('.sq-stub').first()).toBeVisible()
  })
}
