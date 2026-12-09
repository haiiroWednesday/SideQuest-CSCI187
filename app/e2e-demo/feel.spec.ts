import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 9: the app's feel under a thumb. Taps answer at once, buttons give a little when pressed, and the pulsing "now"
// dots animate with opacity and size only, because a growing box-shadow repainted the ticket under it every frame.
test('buttons answer a tap at once and give under the finger; the now dot does not repaint the page', async ({ page }) => {
  await open(page, 'discover', 390)
  const post = page.locator('.sq-category-option').first()
  await expect(post).toBeVisible()
  expect(await post.evaluate(el => getComputedStyle(el).touchAction)).toBe('manipulation')
  const box = (await post.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await expect.poll(() => post.evaluate(el => getComputedStyle(el).scale)).not.toBe('none')
  await page.mouse.up()
  await expect.poll(() => post.evaluate(el => getComputedStyle(el).scale)).toBe('none')
  // every running pulse changes only opacity and transform
  const props = await page.evaluate(() => document.getAnimations().filter(a => /pulse/.test((a as any).animationName || '')).flatMap(a => (a.effect as KeyframeEffect).getKeyframes().flatMap(k => Object.keys(k).filter(p => !['offset', 'easing', 'composite', 'computedOffset'].includes(p)))))
  expect(props.length).toBeGreaterThan(0)
  expect([...new Set(props)].sort()).toEqual(['opacity', 'transform'])
})
