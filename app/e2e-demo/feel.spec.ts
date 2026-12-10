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

// A tapped tab lights up in the same frame as the tap, before its page has been drawn.
test('a tapped tab lights up at once, and the mark clears when the page arrives', async ({ page }) => {
  await open(page, 'discover', 390)
  const seen = await page.evaluate(async () => {
    const got: (string | undefined)[] = []
    window.addEventListener('hashchange', () => got.push(document.documentElement.dataset.going))
    ;(document.querySelector('.sq-tab-map') as HTMLElement).click()
    await new Promise(r => setTimeout(r, 0)); await new Promise(r => requestAnimationFrame(r))
    return got
  })
  expect(seen).toEqual(['map'])
  await expect(page.locator('.sq-tab-map')).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.going)).toBeUndefined()
})
