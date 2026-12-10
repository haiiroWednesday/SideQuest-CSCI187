import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 9: dragging the map slides a picture of it and redraws in full on release. A full redraw per frame made a drag
// run at about 12 frames a second on a slowed processor.
test('a drag slides a picture of the map, and letting go redraws it so taps still land', async ({ page }) => {
  await open(page, 'map', 390)
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => { const f = find(); return f ? f.evaluate('Boolean(window.__map && window.__map.PL)').catch(() => false) : false }, { timeout: 15_000 }).toBe(true)
  const f = find()!
  await page.waitForTimeout(1800) // the opening animation ends
  const box = (await page.locator('iframe').first().boundingBox())!
  const x = box.x + box.width / 2, y = box.y + box.height * .45
  const cam0 = await f.evaluate(() => { const c = (window as any).__map.cam; return [c.x, c.y] })
  await page.mouse.move(x, y); await page.mouse.down()
  for (let i = 1; i <= 12; i++) { await page.mouse.move(x - i * 6, y + i * 4); await page.waitForTimeout(20) }
  expect(await f.evaluate(() => (window as any).__map.panUsed), 'mid-drag frames come from the picture').toBe(true)
  const cam1 = await f.evaluate(() => { const c = (window as any).__map.cam; return [c.x, c.y] })
  expect(Math.hypot(cam1[0] - cam0[0], cam1[1] - cam0[1]), 'the map moved').toBeGreaterThan(5)
  await page.waitForTimeout(250) // a slow release: no coast
  await page.mouse.up()
  await expect.poll(() => f.evaluate(() => (window as any).__map.panUsed)).toBe(false)
  // the picture and a fresh full drawing agree: redraw and compare what is on the canvas
  const same = await f.evaluate(async () => { const cv = document.getElementById('map') as HTMLCanvasElement, a = cv.toDataURL(); window.dispatchEvent(new Event('resize')); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return a === cv.toDataURL() })
  expect(same, 'after release the canvas is a full drawing').toBe(true)
  // a tap on a building still selects it
  const hitXY = await f.evaluate(() => { const m = (window as any).__map, p = m.PL.find((q: any) => q.label === 'Benson'); m.cam.x = p.xy[0] / 10; m.cam.y = p.xy[1] / 10; window.dispatchEvent(new Event('resize')); const r = document.getElementById('map')!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })
  await page.waitForTimeout(200)
  await page.mouse.click(box.x + hitXY[0], box.y + hitXY[1])
  await expect(f.locator('.sticker')).toContainText('Benson')
})
