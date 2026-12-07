import { expect, test } from '@playwright/test'
import { open } from './helpers'

// Extra credit: the map finds you, points an arrow the way you face, turns with you, follows you, and widens when you're off campus.
const MISSION = { latitude: 37.34904, longitude: -121.94098 }
const HOME = { latitude: 37.3536, longitude: -121.9300 }   // about 1 km north-east of campus

async function face(page: import('@playwright/test').Page, heading: number) {
  await page.evaluate(h => { const e = new Event('deviceorientationabsolute') as Event & { alpha: number; absolute: boolean }; Object.assign(e, { alpha: 360 - h, absolute: true }); dispatchEvent(e) }, heading)
}

for (const width of [390, 1280]) {
  test(`on campus: the arrow lands near Mission Church and turns with the phone (${width}px)`, async ({ page, context }, info) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ ...MISSION, accuracy: 15 })
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/map/index.html')
    const btn = page.getByRole('button', { name: 'Show where I am' })
    await btn.click()
    const arrow = page.locator('.me-arrow')
    await expect(arrow).toBeVisible()
    await expect(page.getByRole('button', { name: 'Following you' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#meNote')).toContainText('Live location active')
    // The arrow sits within 80 m of the church on the map's own projection.
    const d = await page.evaluate(() => { const m = (window as any).__map, p = m.PL.find((x: any) => x.label === 'Mission Church'); return Math.hypot(m.ME.fix[0] - p.xy[0], m.ME.fix[1] - p.xy[1]) / 10 })
    expect(d).toBeLessThan(80)
    // Before any compass reading the arrow is hollow: it claims no direction.
    await expect(arrow).toHaveClass(/unknown/)
    await face(page, 90)
    await expect(arrow).not.toHaveClass(/unknown/)
    const a = await arrow.evaluate(e => getComputedStyle(e).transform)
    await face(page, 180)
    await expect.poll(() => arrow.evaluate(e => getComputedStyle(e).transform)).not.toBe(a)
    await page.waitForTimeout(700)
    await page.screenshot({ path: info.outputPath(`on-campus-${width}.png`) })

    // Panning stops following; the button brings you back.
    const box = (await page.locator('#map').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + 40, box.y + 60, { steps: 6 }); await page.mouse.up()
    await expect(page.getByRole('button', { name: 'Back to where I am' })).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Back to where I am' }).click()
    await expect(page.getByRole('button', { name: 'Following you' })).toBeVisible()
  })

  // Nov 30: like Google Maps, a second tap turns the map so the way you face is up, and it keeps turning with you.
  test(`facing mode turns the map with the phone, and the compass turns it back (${width}px)`, async ({ page, context }, info) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ ...MISSION, accuracy: 15 })
    await page.setViewportSize({ width, height: 860 })
    await page.goto('/map/index.html')
    await page.getByRole('button', { name: 'Show where I am' }).click()
    await expect(page.getByRole('button', { name: 'Following you' })).toBeVisible()
    const compass = page.locator('#znorth')
    await expect(compass).toHaveAttribute('aria-disabled', 'true')
    await face(page, 90)
    await page.getByRole('button', { name: 'Following you' }).click()
    await expect(page.getByRole('button', { name: 'Map turns with you' })).toHaveAttribute('aria-pressed', 'true')
    await expect(compass).toBeVisible()
    await expect(compass).toHaveAttribute('aria-label', 'Turn the map back to campus view')
    // The map settles with your heading straight up, so the arrow points up the screen.
    const upright = () => page.evaluate(() => { const m = (window as any).__map; const d = m.faceDeg() + m.cam.r * 180 / Math.PI; return Math.abs(((d % 360) + 540) % 360 - 180) })
    await expect.poll(upright).toBeLessThan(2)
    await page.screenshot({ path: info.outputPath(`facing-${width}.png`) })
    // Turn the phone: the map follows, the arrow stays up.
    await face(page, 200)
    await expect.poll(upright).toBeLessThan(2)
    // Street names stay readable however the map turns; building names stay level.
    await page.screenshot({ path: info.outputPath(`facing-turned-${width}.png`) })
    // The same choice sits in the live-location note, worded for what it will do.
    await expect(page.locator('#meNote').getByRole('button', { name: 'Keep the map still' })).toBeVisible()
    // A third tap goes back to following without turning.
    await page.getByRole('button', { name: 'Map turns with you' }).click()
    await expect(page.getByRole('button', { name: 'Following you' })).toBeVisible()
    await expect.poll(() => page.evaluate(() => Math.abs((window as any).__map.cam.r))).toBeLessThan(.01)
    // The note's button turns it on too.
    await page.locator('#meNote').getByRole('button', { name: 'Turn the map with me' }).click()
    await expect(page.getByRole('button', { name: 'Map turns with you' })).toBeVisible()
    await page.locator('#meNote').getByRole('button', { name: 'Keep the map still' }).click()
    await expect(page.getByRole('button', { name: 'Following you' })).toBeVisible()
    // Turned by hand and left turned after a pan: the compass turns it back.
    await page.getByRole('button', { name: 'Following you' }).click()
    await expect.poll(upright).toBeLessThan(2)
    const box = (await page.locator('#map').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 90, { steps: 6 }); await page.mouse.up()
    await expect(page.getByRole('button', { name: 'Back to where I am' })).toBeVisible()
    expect(await page.evaluate(() => Math.abs((window as any).__map.cam.r))).toBeGreaterThan(.1)
    await compass.click()
    await expect.poll(() => page.evaluate(() => Math.abs((window as any).__map.cam.r))).toBeLessThan(.01)
    await expect(compass).toHaveAttribute('aria-disabled', 'true')
  })
}

test('without a compass, facing mode says so instead of turning the map', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ ...MISSION, accuracy: 15 })
  await page.setViewportSize({ width: 1280, height: 860 })
  await page.goto('/map/index.html')
  await page.getByRole('button', { name: 'Show where I am' }).click()
  // With no compass, the note does not offer to turn the map.
  await expect(page.locator('#meNote')).toContainText('Live location active')
  await expect(page.locator('#meNote').getByRole('button', { name: 'Turn the map with me' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Following you' }).click()
  await expect(page.locator('#meNote')).toContainText('No compass here.')
  expect(await page.evaluate(() => (window as any).__map.cam.r)).toBe(0)
  await page.locator('#meNote').getByRole('button', { name: 'OK' }).click()
  await expect(page.locator('#meNote')).toContainText('Live location active')
})

test('off campus: the map widens to show both, says how far, and an edge tag points back when you scroll away', async ({ page, context }, info) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ ...HOME, accuracy: 30 })
  await page.setViewportSize({ width: 390, height: 860 })
  await page.goto('/map/index.html')
  await page.getByRole('button', { name: 'Show where I am' }).click()
  await expect(page.locator('#meNote')).toContainText(/You're (\d+ m|\d\.\d km) from campus/)
  await page.waitForTimeout(900)
  await expect(page.locator('.me-arrow')).toBeVisible()
  await page.screenshot({ path: info.outputPath('off-campus-fit.png') })

  await page.getByRole('button', { name: 'Show the whole campus' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.waitForTimeout(900)
  const edge = page.getByRole('button', { name: /^You, .* away\. Show me$/ })
  await expect(edge).toBeVisible()
  await page.screenshot({ path: info.outputPath('off-campus-edge.png') })
  await edge.click()
  await expect(page.locator('.me-arrow')).toBeVisible()
})

test('when location is blocked, the map says so and offers to open on its own', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 860 })
  await page.goto('/map/index.html?embed=1')
  await page.evaluate(() => { (navigator.geolocation as any).watchPosition = (_ok: any, err: any) => { err({ code: 1 }); return 1 } })
  await page.getByRole('button', { name: 'Show where I am' }).click()
  await expect(page.locator('#meNote')).toContainText('Location is off here.')
  await expect(page.getByRole('link', { name: 'Open the map on its own' })).toHaveAttribute('href', '/map/index.html')
})

// Nov 24: on her phone the map left a white strip and stacked four bars over the campus.
test('the phone map fills the width, keeps only search and kinds on top, and the event key lives in Key', async ({ page }) => {
  await open(page, 'map', 390)
  const frame = (await page.locator('.sq-map-frame').boundingBox())!
  const fr = page.frameLocator('.sq-map-frame')
  await expect(fr.locator('#map')).toBeVisible()
  const canvas = (await fr.locator('#map').boundingBox())!
  expect(Math.abs(canvas.width - frame.width)).toBeLessThan(2)
  await expect(fr.locator('#walk')).toBeHidden()
  await expect(fr.locator('#evKey')).toHaveCount(0)
  await fr.getByRole('button', { name: 'Key' }).click()
  await expect(fr.locator('#legend')).toContainText('In My Schedule')
  await expect(fr.getByRole('button', { name: 'Show where I am' })).toBeVisible()
})

test('location is opt-in; stop invalidates queued fixes even when the watch ID is zero @cross-browser', async ({ page }) => {
  await page.addInitScript(() => {
    const fixture = { calls: 0, cleared: [] as number[], fix: null as PositionCallback | null, error: null as PositionErrorCallback | null }
    Object.assign(window, { geoFixture: fixture })
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      watchPosition(ok: PositionCallback, error: PositionErrorCallback) { fixture.calls++; fixture.fix = ok; fixture.error = error; return 0 },
      clearWatch(id: number) { fixture.cleared.push(id) },
    } })
  })
  await page.goto('/map/index.html?walk=Ricard%20Observatory')
  await expect(page.locator('#meNote')).toContainText('Destination: Ricard Observatory')
  expect(await page.evaluate(() => (window as any).geoFixture.calls)).toBe(0)
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.locator('#meNote')).toContainText('Finding your location')
  await page.evaluate(p => (window as any).geoFixture.fix({ coords: { ...p, accuracy: 15, heading: null, speed: null } }), MISSION)
  await expect(page.locator('#meNote')).toContainText('Live location active')
  await expect.poll(() => page.evaluate(() => (window as any).__map.WALK.pts?.length ?? 0)).toBeGreaterThan(0)
  const before = await page.evaluate(() => (window as any).__map.WALK.at)
  await page.evaluate(p => (window as any).geoFixture.fix({ coords: { ...p, accuracy: 15, heading: null, speed: null } }), { latitude: MISSION.latitude + .0003, longitude: MISSION.longitude })
  await expect.poll(() => page.evaluate(() => (window as any).__map.WALK.at)).not.toEqual(before)
  expect(await page.evaluate(() => (window as any).__map.ME.follow)).toBe(true)
  await page.getByRole('button', { name: 'Stop location' }).click()
  await expect(page.locator('#meNote')).toContainText('Location off')
  expect(await page.evaluate(() => (window as any).geoFixture.cleared)).toContain(0)
  await page.evaluate(p => (window as any).geoFixture.fix({ coords: { ...p, accuracy: 15 } }), MISSION)
  expect(await page.evaluate(() => ({ fix: (window as any).__map.ME.fix, route: (window as any).__map.WALK.pts }))).toEqual({ fix: null, route: null })
  await expect(page.locator('.me-arrow')).toBeHidden()
  // Selecting a preview does not start GPS; switching back explicitly does.
  await page.evaluate(() => { const m = (window as any).__map, p = m.PL.find((x: any) => x.label === 'Benson'); m.setPretend(p.xy[0], p.xy[1]) })
  await expect(page.locator('#meNote')).toContainText('Route preview (simulation)')
  await page.getByRole('button', { name: 'Preview walking route' }).click()
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.locator('#meNote')).toContainText('Finding your location')
  expect(await page.evaluate(() => ({ preview: (window as any).__map.ME.pretend, simulation: (window as any).__map.SIM.state, calls: (window as any).geoFixture.calls }))).toEqual({ preview: false, simulation: 'off', calls: 2 })
  await page.evaluate(() => (window as any).geoFixture.error({ code: 1 }))
  await expect(page.locator('#meNote')).toContainText('Turn on location to get directions.')
  expect(await page.evaluate(() => (window as any).__map.ME.on)).toBe(false)
  await expect(page.locator('.me-arrow')).toBeHidden()
})


// Drive the real watch callback directly: Chromium's setGeolocation can emit
// POSITION_UNAVAILABLE during a location change, unrelated to route recovery.
test('walking routes recover after leaving campus and returning to the same point @cross-browser', async ({ page }) => {
  await page.addInitScript(() => {
    const fixture = { fix: null as PositionCallback | null, cleared: [] as number[] }
    Object.assign(window, { routeGeo: fixture })
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
      watchPosition(ok: PositionCallback) { fixture.fix = ok; return 0 },
      clearWatch(id: number) { fixture.cleared.push(id) },
    } })
  })
  await page.goto('/map/index.html?walk=Ricard%20Observatory')
  await page.getByRole('button', { name: 'Use my location' }).click()
  const deliver = (p: { latitude: number; longitude: number }) =>
    page.evaluate(coords => (window as any).routeGeo.fix({ coords: { ...coords, accuracy: 15, heading: null, speed: null } }), p)
  const state = () => page.evaluate(() => {
    const w = (window as any).__map.WALK
    return { points: w.pts?.length ?? 0, origin: w.at, metres: w.m, join: w.join }
  })
  await deliver(MISSION)
  await expect.poll(async () => (await state()).points).toBeGreaterThan(0)
  const original = await state()
  await deliver({ latitude: 37.3352, longitude: -121.8811 })
  await expect(page.locator('#meNote')).toContainText("You're off campus")
  expect(await state()).toEqual({ points: 0, origin: null, metres: 0, join: null })
  await deliver(MISSION)
  await expect.poll(async () => (await state()).points).toBeGreaterThan(0)
  expect((await state()).origin).toEqual(original.origin)
  await expect(page.locator('#meNote')).toContainText('to Ricard Observatory')
  await page.evaluate(() => (window as any).__map.walkTo('Unmapped fictional destination 8472'))
  await expect(page.locator('#meNote')).toContainText("Can't find Unmapped fictional destination 8472")
  expect(await page.evaluate(() => {
    const m = (window as any).__map
    return { place: m.WALK.place, run: m.WALK.run, route: m.WALK.pts, origin: m.WALK.at, metres: m.WALK.m, tracking: m.ME.on }
  })).toEqual({ place: null, run: null, route: null, origin: null, metres: 0, tracking: false })
  await deliver(HOME)
  await expect(page.locator('#meNote')).toContainText("Can't find Unmapped fictional destination 8472")
})
