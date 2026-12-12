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

// Dec 12: once opened, the map stays loaded on other tabs, so coming back does not reload the campus.
test('the map stays loaded when you leave it and come back', async ({ page }) => {
  await open(page, 'map', 390)
  const map = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => map()?.evaluate('Boolean(window.__map && window.__map.PL)').catch(() => false), { timeout: 15_000 }).toBe(true)
  await map()!.evaluate('window.__stillHere = true')
  await page.locator('.sq-tab-discover:visible').click()
  await expect(page.locator('.sq-stubs').first()).toBeVisible()
  await expect(page.locator('iframe.sq-map-frame')).toBeHidden()
  await page.locator('.sq-tab-map:visible').click()
  await expect(page.locator('iframe.sq-map-frame')).toBeVisible()
  expect(await map()!.evaluate('window.__stillHere')).toBe(true)
  await expect(page.locator('iframe.sq-map-frame')).toHaveCount(1)
})

// An update to the card that is already open (new events, the minute ticking over) keeps your place and does not
// replay the slide-in. Opening a different place starts at the top and slides in.
test('a map card keeps its scroll and stays still when it refreshes', async ({ page }) => {
  await open(page, 'map', 390)
  const map = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => map()?.evaluate('Boolean(window.__map && window.__map.PL)').catch(() => false), { timeout: 15_000 }).toBe(true)
  const f = map()!
  await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Library')) })
  await expect(f.locator('.sticker')).toBeVisible()
  await f.evaluate(() => { document.getElementById('sideScroll')!.scrollTop = 120 })
  const kept = await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Library')); const sc = document.getElementById('sideScroll')!; return { top: sc.scrollTop, anim: (document.querySelector('.sticker') as HTMLElement).style.animation } })
  expect(kept.top).toBeGreaterThan(0)
  expect(kept.anim).toContain('none')
  const fresh = await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Benson')); return { top: document.getElementById('sideScroll')!.scrollTop, anim: (document.querySelector('.sticker') as HTMLElement).style.animation } })
  expect(fresh).toEqual({ top: 0, anim: '' })
})
