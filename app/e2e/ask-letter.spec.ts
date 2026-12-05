import { expect, test } from '@playwright/test'
import { sharedCatalogHttpFixture, SHARED_APP } from './helpers/sharedCatalog'
import { campusDateFromToday } from '../tests/fixtures/campusDateValue'
import type { EventRow } from '../src/model/eventCatalog'

// The Ask SideQuest letter card (Nov 30, round 6) at phone and laptop size, resting and answered.
// Screenshots go to test-results for the design review; the checks keep the card usable.
const DATE = campusDateFromToday(9)
const rows: EventRow[] = [
  ['11111111-1111-4111-8111-111111111111', 'Ceramics Workshop', 'Ceramics Club', 'Dowd 104', '16:00:00', '18:00:00'],
  ['22222222-2222-4222-8222-222222222222', 'Open Mic Night', 'Poetry Club', 'Benson patio', '19:00:00', '21:00:00'],
].map(([id, title, host, location, start, end]) => ({ id, title, host_name: host, description: `${title}.`, location, event_date: DATE, start_time: start, end_time: end }))

for (const [width, height] of [[390, 844], [1280, 900]] as const) {
  test(`Ask SideQuest letter card (${width}px)`, async ({ browser }, info) => {
    const backend = sharedCatalogHttpFixture(rows)
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })
    try {
      await backend.attach(context)
      await context.addInitScript(() => { try { sessionStorage.setItem('sidequest.setup.later.v2:device', '1') } catch { /* no storage */ } })
      await context.route('**/api/ai/status', route => route.fulfill({ json: { available: true } }))
      await context.route('**/api/ai/discover', route => route.fulfill({ json: {
        matches: rows.map(r => ({ id: r.id, title: r.title, date: r.event_date, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5), location: r.location })),
        timeInterpretation: { date: DATE, dateEnd: DATE, start: null, end: null, applied: 'full_window' }, catalogTruncated: false,
      } }))
      const page = await context.newPage()
      await page.goto(SHARED_APP)
      const card = page.locator('.sq-ai')
      const box = page.getByRole('searchbox', { name: 'I’m in the mood for' })
      await expect(box).toBeVisible()
      await expect(card.getByRole('heading', { name: /Dear SideQuest/ })).toBeVisible()
      // Nov 30: the card sits above the filters, so the filters stay on top of the events they narrow.
      const kinds = page.locator('.sq-categories')
      expect((await card.boundingBox())!.y).toBeLessThan((await kinds.boundingBox())!.y)
      await page.screenshot({ path: info.outputPath(`ask-order-${width}.png`) })
      await card.scrollIntoViewIfNeeded()
      await page.waitForTimeout(400)
      await card.screenshot({ path: info.outputPath(`ask-letter-${width}-resting.png`) })
      // Only the letter is torn (Nov 30): the ASK · AI strip keeps straight edges, so its top and bottom rows are
      // solid maroon all the way across instead of being bitten by the tear.
      const stub = card.locator('.sq-ai-stub')
      const s = (await stub.boundingBox())!
      for (const y of [s.y + 1, s.y + s.height - 2]) {
        const png = await page.screenshot({ clip: { x: s.x + 4, y, width: s.width - 10, height: 1 } })
        const maroon = await page.evaluate(async b64 => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
          const g = c.getContext('2d')!; g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data
          let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 90 && d[i] < 150 && d[i + 1] < 50 && d[i + 2] < 70) n++
          return n / (d.length / 4)
        }, png.toString('base64'))
        expect(maroon, 'the strip edge is bitten by the torn paper').toBeGreaterThan(0.95)
      }
      // Nov 30, Cyn: on a laptop the tear stretched with the card and left a wide cream gap beside the strip
      // ("too much white space"). Along the strip's whole height, the gold paper starts within 8px of it.
      const edge = await page.screenshot({ clip: { x: s.x + s.width, y: s.y + 8, width: 40, height: s.height - 16 } })
      const widestGap = await page.evaluate(async b64 => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
        const g = c.getContext('2d')!; g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data
        let widest = 0
        for (let y = 0; y < img.height; y++) {
          let x = 0
          while (x < img.width) { const i = (y * img.width + x) * 4; if (d[i] > 230 && d[i + 1] > 190 && d[i + 1] < 225 && d[i + 2] < 140) break; x++ }
          widest = Math.max(widest, x)
        }
        return widest
      }, edge.toString('base64'))
      expect(widestGap, 'cream gap between the strip and the paper').toBeLessThanOrEqual(8)
      const b = (await box.boundingBox())!
      expect(b.height).toBeGreaterThanOrEqual(44)
      await box.fill('something creative next week')
      await page.getByRole('button', { name: 'Find events' }).click()
      await expect(page.getByRole('button', { name: 'View AI suggestion for Open Mic Night' })).toBeVisible()
      await card.screenshot({ path: info.outputPath(`ask-letter-${width}-answered.png`) })
    } finally { await context.close() }
  })
}
