// Runs only through test-disposable-supabase.mjs, which guards loopback endpoints
// and owns the disposable database lifecycle. No browser routes are mocked.
import { expect } from '@playwright/test'

const card = (page, title) => page.getByRole('button', { name: 'View details for ' + title, exact: true })
const detail = page => page.locator('.sq-sticker-card:visible')

export async function verifyDatabaseCatalog({ browser, base, admin, app, json, pass, runId, expectQuiet }) {
  const config = await json(await app('/api/catalog'), 200, 'Catalog configuration')
  expect(config.shared).toBe(true)
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  const title = ('Disposable ' + runId + ' student art and technology workshop with extended title').padEnd(80, 'x')
  const draft = {
    title, hostName: 'Disposable test organizer', description: 'First database occurrence ' + runId,
    location: 'Library, second floor, room near the east entrance',
    date, start: '14:00', end: '15:00',
  }
  const first = await json(await app('/api/events', undefined, draft), 201, 'Create first fixture')
  const second = await json(await app('/api/events', undefined, {
    ...draft, description: 'Second database occurrence ' + runId, start: '14:30', end: '15:30',
  }), 201, 'Create overlapping fixture')
  expect(first.id).not.toBe(second.id)
  const bad = await app('/api/events', undefined, { ...draft, title: 'Invalid ' + runId, end: '' })
  expect(bad.status).toBe(400)
  const stored = await admin.from('events').select('id,title,description,event_date,start_time,end_time').in('id', [first.id, second.id])
  expect(stored.error).toBeNull()
  expect(stored.data).toHaveLength(2)
  for (const event of [first, second]) {
    const row = stored.data.find(item => item.id === event.id)
    expect(row).toMatchObject({ title, description: event.description, event_date: date })
    expect(row.start_time.slice(0, 5)).toBe(event.start)
    expect(row.end_time.slice(0, 5)).toBe(event.end)
  }
  const rejected = await admin.from('events').select('id').eq('title', 'Invalid ' + runId)
  expect(rejected.error).toBeNull()
  expect(rejected.data).toHaveLength(0)
  pass('Real public API writes preserve database identity, times and validation')

  // Fresh independent browser profiles, one on a narrow phone, one desktop.
  // The actual built index.html, not demo.html, is the only page loaded.
  for (const width of [320, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    try {
      const page = await context.newPage()
      await page.goto(base + '/#discover')
      const cards = card(page, title)
      await expect(cards).toHaveCount(2, { timeout: 20_000 })
      expect(await page.locator('html').getAttribute('data-quiet')).toBe(expectQuiet ? '1' : null)
      await expect(page.getByTestId('catalog-not-shared')).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('sidequest.demo-seed.v7'))).toBeNull()
      // Read both same-title occurrences separately, by their chronological order.
      for (const [index, event] of [first, second].entries()) {
        await cards.nth(index).click()
        await expect(detail(page)).toContainText(event.description)
        const bounds = await detail(page).boundingBox()
        expect(bounds.x).toBeGreaterThanOrEqual(-1)
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1)
        if (width === 320) await page.getByRole('button', { name: 'Close details' }).click()
      }
      await page.reload()
      await expect(card(page, title)).toHaveCount(2, { timeout: 20_000 })
    } finally {
      await context.close()
    }
  }
  pass('Two clean browser profiles read distinct persisted occurrences at 320px and 1280px and after reload')
  return verifyRealtime({ browser, base, admin, app, json, pass, runId, draft, title })
}

async function verifyRealtime({ browser, base, admin, app, json, pass, runId, draft, title }) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    // Wait for a genuine WebSocket frame, not an arbitrary sleep or a mocked transport.
    const cdp = await context.newCDPSession(page)
    const sockets = new Set()
    let connected = false
    const changes = new Set()
    await cdp.send('Network.enable')
    cdp.on('Network.webSocketCreated', e => {
      if (new URL(e.url).pathname === '/api/events/live') sockets.add(e.requestId)
    })
    cdp.on('Network.webSocketHandshakeResponseReceived', e => {
      if (sockets.has(e.requestId) && e.response.status === 101) connected = true
    })
    page.on('websocket', ws => {
      if (new URL(ws.url()).pathname !== '/api/events/live') return
      ws.on('framereceived', frame => {
        try {
          const message = JSON.parse(String(frame.payload))
          if (message.type === 'catalog.changed') changes.add(message.eventId)
        } catch { /* unrelated frames cannot satisfy the assertion */ }
      })
    })
    await page.goto(base + '/#discover')
    await expect(card(page, title)).toHaveCount(2)
    await expect.poll(() => connected, { timeout: 15_000 }).toBe(true)
    const liveTitle = 'Realtime and group fixture ' + runId
    await expect(card(page, liveTitle)).toHaveCount(0)
    let navigations = 0
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++ })
    // A different client writes through the real server; the observing browser stays untouched.
    const live = await json(await app('/api/events', undefined, { ...draft, title: liveTitle, description: 'Live database event ' + runId }), 201, 'Live catalog write')
    await expect.poll(() => changes.has(live.id), { timeout: 15_000 }).toBe(true)
    await expect(card(page, liveTitle)).toBeVisible({ timeout: 15_000 })
    expect(navigations).toBe(0)
    const stored = await admin.from('events').select('id').eq('id', live.id)
    expect(stored.error).toBeNull()
    expect(stored.data).toEqual([{ id: live.id }])
    pass('Real WebSocket notification updates an already-open independent browser from PostgreSQL without reload')
    return live
  } finally {
    await context.close()
  }
}

export async function verifyAccountPlan({ page, userId, otherUserId, event, admin, pass }) {
  await page.setViewportSize({ width: 320, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  console.log('CHECK: open signed-in Discover')
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: 'Discover', exact: true }).click()
  await expect(page).toHaveURL(/#discover$/)
  console.log('CHECK: open persisted event card')
  await expect(card(page, event.title)).toBeVisible({ timeout: 15_000 })
  await card(page, event.title).click()
  await expect(detail(page)).toContainText(event.description)
  console.log('CHECK: save plan from event details')
  const add = detail(page).locator('.sq-plan-button')
  await expect(add).toHaveText(/^(Plan it|\+ Plan to attend)$/)
  await expect(add).toBeEnabled()
  await add.click()
  async function savedIds() {
    const rows = await admin.from('my_plans').select('user_id,event_id').eq('event_id', event.id)
    expect(rows.error).toBeNull()
    return rows.data.map(row => row.user_id)
  }
  await expect.poll(savedIds, { timeout: 15_000 }).toEqual([userId])
  expect(await savedIds()).not.toContain(otherUserId)
  console.log('CHECK: remove saved plan from event details')
  // Use the semantic button class within the verified card; its hidden accessible
  // suffix can vary with whitespace across browser builds.
  const remove = detail(page).locator('button.sq-card-remove')
  await expect(remove).toHaveAccessibleName(/Remove.*from My Schedule/)
  await expect(remove).toBeEnabled()
  await remove.click()
  await expect.poll(savedIds, { timeout: 15_000 }).toEqual([])
  const stillPublic = await admin.from('events').select('id').eq('id', event.id)
  expect(stillPublic.error).toBeNull()
  expect(stillPublic.data).toEqual([{ id: event.id }])
  console.log('CHECK: close event details')
  await detail(page).getByRole('button', { name: 'Close details' }).click()
  await expect(detail(page)).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 900 })
  pass('Real signed-in mobile card save/remove writes the correct account row and preserves the public event')
}

export async function verifyGroupBrowser({ a, b, c, event, app, json, pass }) {
  const nav = page => page.getByRole('navigation', { name: 'SideQuest primary' })
  const panel = page => page.locator('.sq-group-plan')
  const choice = page => page.locator('.sq-group-list-choice').filter({ hasText: event.title })
  const refreshList = page => page.getByRole('button', { name: 'Refresh group list' }).click()
  for (const user of [a, b, c]) {
    if (!user.page.url().endsWith('#groups')) await nav(user.page).getByRole('link', { name: 'Groups', exact: true }).click()
    await expect(user.page.getByRole('heading', { name: 'Your group outings' })).toBeVisible()
  }
  console.log('CHECK: create group via actual UI')
  await a.page.getByLabel('Choose a real campus event').selectOption(event.id)
  await a.page.getByRole('button', { name: 'Create group proposal' }).click()
  await expect(panel(a.page)).toContainText(event.title)
  const groups = await json(await app('/api/groups', a.token), 200, 'Organizer group list')
  const plan = groups.find(item => item.eventId === event.id)
  expect(plan).toBeTruthy()
  const path = '/api/groups/' + plan.id
  console.log('CHECK: invite member; outsider cannot enumerate plan')
  await a.page.getByLabel('Participant account ID').fill(b.id)
  await a.page.getByRole('button', { name: 'Invite participant' }).click()
  await expect(panel(a.page).getByRole('region', { name: 'Pending invitations' })).toContainText(b.id)
  await refreshList(c.page)
  await expect(c.page.getByText('No shared plans yet.')).toBeVisible()
  expect((await app(path, c.token)).status).toBeGreaterThanOrEqual(400)
  await refreshList(b.page)
  await choice(b.page).click()
  await expect(panel(b.page)).toContainText('Invitation:')
  await b.page.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(panel(b.page)).toContainText('Choose one response.')
  console.log('CHECK: conditional note remains tentative')
  await b.page.getByRole('button', { name: 'If…', exact: true }).click()
  await b.page.getByLabel('Your note for the group (optional)').fill('After class only')
  await b.page.getByRole('button', { name: 'Save note' }).click()
  await expect(panel(b.page)).toContainText('Your note: After class only')
  await a.page.getByRole('button', { name: 'Refresh responses' }).click()
  await expect(panel(a.page)).toContainText('After class only')
  await expect(a.page.getByRole('button', { name: 'Confirm group outing' })).toBeDisabled()
  await b.page.getByRole('button', { name: 'Works for me', exact: true }).click()
  await expect(panel(b.page)).toContainText('Current response: Works for me')
  await a.page.getByRole('button', { name: 'Refresh responses' }).click()
  await a.page.getByRole('button', { name: 'Confirm group outing' }).click()
  await expect(panel(a.page).locator('.sq-group-state')).toHaveText('Confirmed')
  await b.page.getByRole('button', { name: 'Refresh responses' }).click()
  await expect(panel(b.page).locator('.sq-group-state')).toHaveText('Confirmed')
  const persisted = await json(await app(path, a.token), 200, 'Confirmed database-backed plan')
  expect(persisted.status).toBe('confirmed')
  expect(persisted.participants.find(item => item.userId === b.id)?.response).toBe('works')
  // Clean up this UI fixture via the existing consent-preserving leave operation.
  await b.page.getByRole('button', { name: /Leave group/ }).click()
  await expect(panel(b.page)).toHaveCount(0)
  pass('Two real signed-in browsers create, invite, accept, conditionally respond, confirm and leave; outsider isolated')
}
