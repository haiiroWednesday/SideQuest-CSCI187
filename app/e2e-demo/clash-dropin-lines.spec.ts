import { expect, test, type Page } from '@playwright/test'
import { noSidewaysScroll, shooter } from './helpers'

// Cyn, Dec 4: a drop-in counts as a clash only when it cannot get 20 minutes clear of your other plans, and when
// clubs run back to back all afternoon you can keep one club's whole line instead of choosing hour by hour.
const NOW = new Date('2026-11-24T16:00:00Z') // 8am on campus
const id = (i: number) => `dddddddd-0000-4000-8000-${String(i + 1).padStart(12, '0')}`
type Ev = [start: string, end: string, title: string, host: string, location: string, attend?: 'dropin']

async function seed(page: Page, events: Ev[], width: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
  await page.clock.install({ time: NOW })
  const rows = events.map(([s, e, title, host, location, attend], i) => ({ id: id(i), title, host_name: host, description: `${title}.`, location, event_date: '2026-11-24', start_time: `${s}:00`, end_time: `${e}:00`, ...(attend ? { attend } : {}) }))
  await page.addInitScript(([rows, ids]) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.clear()
    localStorage.setItem('sidequest.local-catalog.v1', JSON.stringify(rows))
    localStorage.setItem('sidequest.planned-event-ids.v1', JSON.stringify(ids))
    localStorage.setItem('sidequest.demo-seed.v7', '2026-11-24')
    sessionStorage.setItem('sidequest.setup.later.v2:device', '1')
  }, [rows, rows.map(r => r.id)] as const)
  await page.goto('/demo.html#schedule')
  await page.addStyleTag({ content: '[class*=toast],.sq-look{visibility:hidden!important}' })
}

const DROP_INS: Ev[] = [
  ['10:00', '12:00', 'Coffee and donuts', 'Career Center', 'Lucas Hall Lobby', 'dropin'],
  ['11:00', '12:00', 'Career panel', 'Career Center', 'Lucas 107'],
  ['14:00', '16:00', 'Free bagel table', 'ASG', 'Benson Center', 'dropin'],
  ['14:30', '16:30', 'Club fair', 'CSI', 'Benson Center', 'dropin'],
]
const TRACKS: Ev[] = (['Art Club', 'Outdoors Club', 'ACM'] as const).flatMap((host, h) =>
  ['13', '14', '15'].map((hr, k) => [`${hr}:00`, `${Number(hr) + 1}:00`, `${['Pottery', 'Climbing', 'Hack night'][h]} ${k + 1}`, host, ['Fine Arts Building', 'Malley', 'SCDI'][h]] as Ev))

for (const width of [390, 1280]) {
  test(`drop-ins that fit beside other plans are no clash, and say when to stop by (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await seed(page, DROP_INS, width)
    await expect(page.locator('.sqm-label:visible', { hasText: 'Club fair' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: /clash/i })).toHaveCount(0)
    // Exactly the three drop-ins carry the tag. The panel starts at a set time.
    for (const t of ['Coffee and donuts', 'Free bagel table', 'Club fair']) await expect(page.locator('.sqm-label:visible', { hasText: t }).first().locator('.sqm-drop')).toHaveText('drop in')
    await expect(page.locator('.sqm-label:visible', { hasText: 'Career panel' }).first().locator('.sqm-drop')).toHaveCount(0)
    await shot('no-clash')
    // Opening the donut table says when to go so the panel still fits.
    await page.locator('.sqm-label:visible', { hasText: 'Coffee and donuts' }).first().click({ force: true })
    // Dec 5: it opens as Discover's card, which keeps My Schedule's note on when to stop by.
    await expect(page.locator('.sq-lift-layer .sq-pill-visit:visible').filter({ hasText: 'Drop in 10–11am' }).first()).toBeVisible()
    await shot('drop-in-10-11')
    await noSidewaysScroll(page)
  })

  test(`three clubs back to back all afternoon: keep one club's whole line (${width}px)`, async ({ page }, info) => {
    const shot = shooter(page, info)
    await seed(page, TRACKS, width)
    const open = page.getByRole('button', { name: /^3 clashes/ })
    await expect(open).toBeVisible()
    await shot('schedule')
    await open.click()
    const sheet = page.getByRole('dialog', { name: /Clash/ })
    await expect(sheet.getByRole('heading', { name: 'Keep a whole line' })).toBeVisible()
    const keep = sheet.getByRole('button', { name: /^Keep this line ?: Pottery 1, Pottery 2 and Pottery 3/ })
    await expect(keep).toBeVisible()
    await expect(sheet.getByRole('button', { name: /^Keep this line/ })).toHaveCount(3)
    await shot('lines')
    await keep.click()
    await expect(sheet).toBeHidden()
    await expect(page.getByRole('button', { name: /clash/i })).toHaveCount(0)
    for (const t of ['Pottery 1', 'Pottery 2', 'Pottery 3']) await expect(page.locator('.sqm-label:visible', { hasText: t }).first()).toBeVisible()
    await expect(page.locator('.sqm-label:visible', { hasText: 'Climbing 1' })).toHaveCount(0)
    await expect(page.locator('.sqm-drop')).toHaveCount(0)
    await shot('kept-pottery')
  })
}
