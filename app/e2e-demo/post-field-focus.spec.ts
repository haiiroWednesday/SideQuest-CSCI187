import { expect, test } from '@playwright/test'

// Dec 1 keyboard check: the Post field being typed in carries a 3px red-deep underline, not only a faint tint.
for (const width of [390, 1280]) test(`Post: the focused field shows a 3px underline (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 860 })
  await page.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
  await page.goto('/demo.html#post')
  const field = page.getByLabel(/event name/i).first()
  await field.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(field).toBeFocused()
  await expect.poll(() => field.evaluate(el => getComputedStyle(el).boxShadow)).toMatch(/inset.*-3px|-3px.*inset/)
})
