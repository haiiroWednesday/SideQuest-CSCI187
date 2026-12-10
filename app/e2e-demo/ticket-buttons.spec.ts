import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 9: filled buttons are small tickets with a half-circle notch on each side (a brush stroke read as slanted).
// Badges, pills and highlighter marks keep the brush. The map drops its walking and location footnotes.
test('filled buttons are tickets; badges keep the brush; the map has no footnotes under walks', async ({ page }) => {
  await open(page, 'discover', 390)
  const mask = (sel: string, pseudo: string | null = null) => page.locator(sel).first().evaluate((el, p) => { const s = getComputedStyle(el, p); return (s as any).webkitMaskImage || s.maskImage }, pseudo)
  expect(await mask('.sq-categories .sq-category-option', '::before')).toContain('radial-gradient')
  expect(await mask('.sq-tab-schedule .sq-badge, .sq-badge', '::before')).not.toContain('radial-gradient')
  await open(page, 'map', 390)
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => { const f = find(); return f ? f.evaluate('Boolean(window.__map && window.__map.PL)').catch(() => false) : false }, { timeout: 15_000 }).toBe(true)
  const f = find()!
  await f.evaluate(() => { const m = (window as any).__map; m.select(m.PL.find((p: any) => p.label === 'Library')) })
  const go = f.locator('.sticker .sq-plan-button').first()
  await expect(go).toBeVisible()
  expect(await go.evaluate(el => { const s = getComputedStyle(el, '::before'); return (s as any).webkitMaskImage || s.maskImage })).toContain('radial-gradient')
  await expect(f.locator('body')).not.toContainText('easy pace')
  await expect(f.locator('body')).not.toContainText('Your position stays on this map')
})
