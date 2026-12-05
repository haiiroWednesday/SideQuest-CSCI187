import { expect, test } from '@playwright/test'
import { NOW, shooter } from './helpers'

// Dec 1, Cyn: the demo needs a Google Connect. The review build has no server, so Bring in busy time shows a
// stand-in that walks the same steps as the real panel and says it is a demo: what SideQuest sees, a permission
// step labelled as a stand-in, then Google's sample busy time in the week in Google blue. Disconnect takes it out.
for (const width of [390, 1280]) {
  test(`the demo connects Google Calendar and its busy time comes in blue (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
    await page.clock.install({ time: NOW })
    await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
    await page.goto('/demo.html#schedule')
    await page.addStyleTag({ content: '[class*=toast]{visibility:hidden!important}' })

    // The week key: plans are drawn as tinted blocks with a coloured edge, never a plain white box.
    const plansKey = page.locator('.sq-mbar-key .sq-key-busy')
    expect(await plansKey.evaluate(e => getComputedStyle(e).backgroundImage)).toContain('linear-gradient')
    await expect(page.locator('.sq-wk-busy-g')).toHaveCount(0)

    const bringIn = async () => {
      const edit = page.getByRole('button', { name: /^Edit busy times$/ })
      if (await edit.getAttribute('aria-expanded') !== 'true') await edit.click()
      await page.getByRole('button', { name: /Bring in a week of busy time/ }).click()
    }
    await bringIn()
    const panel = page.locator('.sq-google-demo')
    await expect(panel).toContainText('Demo: sample busy time, no Google account used.')
    await panel.scrollIntoViewIfNeeded()
    await shot('panel')
    await panel.getByRole('button', { name: 'Connect Google' }).click()
    const ask = panel.getByRole('group', { name: "Stand-in for Google's permission screen" })
    await expect(ask).toContainText('Start and end times only.')
    await shot('permission-stand-in')
    // Cancel goes back without connecting.
    await ask.getByRole('button', { name: 'Cancel' }).click()
    await expect(panel.getByRole('button', { name: 'Connect Google' })).toBeVisible()
    await panel.getByRole('button', { name: 'Connect Google' }).click()
    await Promise.all([page.waitForURL(/\?google#schedule$/), panel.getByRole('button', { name: 'Allow' }).click()])

    // Back on My Schedule: Google's busy time is in the week, in Google blue, and the key names it.
    await page.addStyleTag({ content: '[class*=toast]{visibility:hidden!important}' })
    await expect(page.locator('.sq-mbar-key')).toContainText('Google Calendar')
    expect(await page.locator('.sq-wk-busy-g').count()).toBeGreaterThan(0)
    expect(await page.locator('.sq-wk-busy-g').first().evaluate(e => getComputedStyle(e).backgroundColor)).toBe('rgb(66, 133, 244)')
    await shot('week-with-google')
    await bringIn()
    await expect(page.locator('.sq-google-demo .sq-google-note')).toHaveText('Connected. 3 busy times from Google this week, in blue.')
    await Promise.all([page.waitForURL(/demo\.html#schedule$/), page.locator('.sq-google-demo').getByRole('button', { name: 'Disconnect' }).click()])
    await expect(page.locator('.sq-wk-busy-g')).toHaveCount(0)
  })
}
