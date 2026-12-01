import { expect, test, type Page } from '@playwright/test'

// Tap targets on a phone (Nov 30). The default "compact" look zooms the page to .88 on phones, so a
// 46px button is drawn about 40px tall. This measures what a thumb actually gets: the drawn box of
// every control on the main pages at 390px, which must be at least 44 by 44. A radio or checkbox
// counts by its label, the part you tap.
const MIN = 44

async function smallTargets(page: Page) {
  return page.evaluate(min => {
    const list = [...document.querySelectorAll<HTMLElement>('button, a[href], [role=button], [role=tab], input:not([type=hidden]), select, summary')]
    return list.filter(el => {
      // The plan blocks inside the phone's day strip are drawn to scale (an hour is a few pixels);
      // the same plans are listed below the strip as full-size tickets.
      if (el.matches('.sqm-plan')) return false
      // Trail stop names (Nov 30) are drawn to the trail's scale like .sqm-plan and sit 22px apart when plans
      // overlap, so a 44px box would cover the next name. They are rows at least 44px wide, spaced as WCAG 2.5.8
      // allows, and the ticket each opens carries the full-size buttons.
      if (el.matches('.sqm-label-btn')) return el.getBoundingClientRect().width < min - 0.5
      const r = el.getBoundingClientRect(), s = getComputedStyle(el)
      if (!r.width || !r.height || s.visibility === 'hidden') return false
      const label = el.matches('input[type=radio], input[type=checkbox]') ? el.closest('label') : null
      const box = label ? label.getBoundingClientRect() : r
      return Math.min(box.width, box.height) < min - 0.5
    }).map(el => {
      const r = el.getBoundingClientRect()
      const name = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
      return `${name} (${Math.round(r.width)}x${Math.round(r.height)})`
    })
  }, MIN)
}

const open = async (page: Page, hash: string) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => { try { localStorage.setItem('sidequest.setup.v1', 'done') } catch { /* no storage */ } })
  await page.goto(`/demo.html#${hash}`)
}

test('Discover: every control is at least 44px on a phone', async ({ page }) => {
  await open(page, 'discover')
  await page.locator('.sq-stub').first().waitFor()
  expect(await smallTargets(page)).toEqual([])
})

const NOW = new Date('2026-11-24T18:40:00Z')
const D = (n: number) => new Date(Date.UTC(2026, 10, 24 + n)).toISOString().slice(0, 10)
async function seedPlans(page: Page, days: number[]) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.clock.install({ time: NOW })
  const rows = days.map((d, i) => ({ id: `aaaaaaaa-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, title: `Plan ${i + 1}`, host_name: 'Art Club', description: 'Sample.', location: 'Benson', event_date: D(d), start_time: '15:00:00', end_time: '16:00:00' }))
  await page.addInitScript(([rows, ids, today]) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.clear()
    localStorage.setItem('sidequest.setup.v1', 'done')
    localStorage.setItem('sidequest.local-catalog.v1', JSON.stringify(rows))
    localStorage.setItem('sidequest.planned-event-ids.v1', JSON.stringify(ids))
    localStorage.setItem('sidequest.demo-seed.v7', today)
  }, [rows, rows.map(r => r.id), D(0)] as const)
  await page.goto('/demo.html#schedule')
}

test('My Schedule with plans: every control is at least 44px on a phone', async ({ page }) => {
  await seedPlans(page, [0, 2])
  await page.getByRole('heading', { name: 'Your week' }).waitFor()
  await page.waitForTimeout(800)
  expect(await smallTargets(page)).toEqual([])
})

test('Post: every control is at least 44px on a phone', async ({ page }) => {
  await open(page, 'post')
  await page.locator('#post-title').waitFor()
  expect(await smallTargets(page)).toEqual([])
})

test('a day with nothing planned: See what fits is thumb-sized', async ({ page }) => {
  await seedPlans(page, [0, 2])
  await page.getByRole('button', { name: 'Wed 25 Nov' }).click()
  const link = page.getByRole('link', { name: 'See what fits' }).first()
  await link.waitFor()
  const box = (await link.boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MIN)
})
