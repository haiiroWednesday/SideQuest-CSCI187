import { test, expect } from '@playwright/test'
import { open } from './helpers'

// Dec 9: on Sobrato and Casa Italiana, small dents and bays (under 4 m) in the outline are flattened, because with side
// walls each one became a dark sliver. The outline keeps its size and its square corners. Every other building keeps
// its surveyed outline (Swig and Dunne looked fine as they were).
test('Sobrato and Casa Italiana are drawn without small dents, other buildings are untouched', async ({ page }) => {
  await open(page, 'map', 1280)
  const find = () => page.frames().find(f => f.url().includes('map/index.html'))
  await expect.poll(async () => { const f = find(); return f ? f.evaluate('Boolean(window.__map && window.__map.PL)').catch(() => false) : false }, { timeout: 15_000 }).toBe(true)
  const got = await find()!.evaluate(async () => {
    const m = (window as any).__map, raw = await (await fetch('data.json')).json()
    const box = (rs: number[][]) => { const f = rs.flat(), xs = f.filter((_, i) => i % 2 === 0), ys = f.filter((_, i) => i % 2 === 1); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
    const same = ['Swig', 'Dunne', 'Finn', 'Graham', 'Library'].filter(label => { const id = m.PL.findIndex((p: any) => p.label === label); return JSON.stringify(m.D.b.filter((b: any) => b.c && b.p === id).map((b: any) => b.r)) === JSON.stringify(raw.b.filter((b: any) => b.c && b.p === id).map((b: any) => b.r)) })
    return { same, halls: ['Casa Italiana', 'Sobrato Hall'].map(label => {
      const id = m.PL.findIndex((p: any) => p.label === label)
      const now = m.D.b.filter((b: any) => b.c && b.p === id), was = raw.b.filter((b: any) => b.c && b.p === id)
      const pts = (bs: any[]) => bs.reduce((n, b) => n + b.r.reduce((k: number, r: number[]) => k + r.length / 2, 0), 0)
      let shortJogs = 0
      for (const b of now) for (const r of b.r) { const n = r.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]) < 20) shortJogs++ } }
      const a = box(now.flatMap((b: any) => b.r)), z = box(was.flatMap((b: any) => b.r))
      return { label, now: pts(now), was: pts(was), shortJogs, drift: Math.max(...a.map((v, i) => Math.abs(v - z[i]))) }
    }) }
  })
  expect(got.same, 'other buildings keep their outline').toEqual(['Swig', 'Dunne', 'Finn', 'Graham', 'Library'])
  for (const g of got.halls) {
    expect(g.now, g.label + ' has fewer corners').toBeLessThan(g.was * 0.7)
    expect(g.shortJogs, g.label + ' has no edge under 2 m').toBe(0)
    expect(g.drift, g.label + ' keeps its size (within 4 m)').toBeLessThanOrEqual(40)
  }
})
