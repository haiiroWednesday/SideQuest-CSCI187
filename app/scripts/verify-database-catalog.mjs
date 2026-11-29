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
  expect(first).not.toHaveProperty('editKey')
  expect(second).not.toHaveProperty('editKey')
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
      console.log('CHECK: open production catalog at ' + width + 'px')
      await page.goto(base + '/#discover')
      const cards = card(page, title)
      await expect(cards).toHaveCount(2, { timeout: 20_000 })
      expect(await page.locator('html').getAttribute('data-quiet')).toBe(expectQuiet ? '1' : null)
      if (expectQuiet) {
        console.log('CHECK: dismiss first-run setup at ' + width + 'px')
        const setup = page.getByRole('dialog', { name: 'When are you busy?' })
        await setup.getByRole('button', { name: 'Not now' }).click()
        await expect(setup).toHaveCount(0)
      }
      await expect(page.getByTestId('catalog-not-shared')).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('sidequest.demo-seed.v7'))).toBeNull()
      // Read both same-title occurrences separately, by their chronological order.
      for (const [index, event] of [first, second].entries()) {
        console.log('CHECK: open database occurrence ' + (index + 1) + ' at ' + width + 'px')
        const row = page.locator('[data-flip-id="' + event.id + '"]')
        const target = row.getByRole('button', { name: 'View details for ' + title, exact: true })
        await expect(target).toBeVisible()
        await target.click()
        const openDetail = expectQuiet ? row.locator('.sq-flip-back .sq-sticker-card') : detail(page)
        if (expectQuiet) {
          console.log('CHECK: verify visible flipped details at ' + width + 'px')
          try {
            await expect(row.locator('.sq-flip[data-axis="X"]')).toHaveCount(1)
            await expect(row.locator('.sq-flip-done')).toHaveCount(1)
            await expect(openDetail).toBeVisible()
            await expect(openDetail).toContainText(event.description)
          } catch (error) {
            // Only structural data from anonymous, synthetic catalog pages.
            console.log('PUBLIC CARD DIAGNOSTICS: ' + JSON.stringify(await page.evaluate(() => ({
              layout: localStorage.getItem('sidequest.discover-layout.v1'),
              board: document.querySelector('.sq-board')?.className,
              flips: [...document.querySelectorAll('.sq-flip')].map(el => el.className),
              setup: Boolean(document.querySelector('.sq-setup')),
              visibleDetails: document.querySelectorAll('.sq-sticker-card').length,
            }))))
            throw error
          }
        } else await expect(openDetail).toContainText(event.description)
        await expect(openDetail.getByRole('link', { name: 'Edit your event' })).toHaveCount(0)
        const bounds = await openDetail.boundingBox()
        expect(bounds.x).toBeGreaterThanOrEqual(-1)
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1)
        if (expectQuiet || width === 320) {
          console.log('CHECK: close database occurrence ' + (index + 1) + ' at ' + width + 'px')
          await openDetail.getByRole('button', { name: 'Close details' }).click()
          await expect(target).toBeVisible()
          await expect(cards).toHaveCount(2)
        }
      }
      await page.reload()
      await expect(card(page, title)).toHaveCount(2, { timeout: 20_000 })
      if (expectQuiet) await expect(page.getByRole('dialog', { name: 'When are you busy?' })).toHaveCount(0)
    } finally {
      await context.close()
    }
  }
  pass('Two clean browser profiles read distinct persisted occurrences at 320px and 1280px and after reload')
  return verifyRealtime({ browser, base, admin, app, json, pass, runId, draft, title, expectQuiet })
}

async function verifyRealtime({ browser, base, admin, app, json, pass, runId, draft, title, expectQuiet }) {
  const contexts = []
  const liveTitle = 'Realtime and group fixture ' + runId
  try {
    const observers = []
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } })
      contexts.push(context)
      const page = await context.newPage()
      await page.addInitScript(() => {
        const NativeSocket = window.WebSocket
        window.WebSocket = class extends NativeSocket {
          constructor(...args) {
            super(...args)
            if (new URL(String(args[0])).pathname === '/api/events/live') window.__acceptanceCatalogSocket = this
          }
        }
      })
      const cdp = await context.newCDPSession(page)
      const sockets = new Set(), changes = new Set()
      let handshakes = 0, navigations = 0
      await cdp.send('Network.enable')
      cdp.on('Network.webSocketCreated', e => {
        if (new URL(e.url).pathname === '/api/events/live') sockets.add(e.requestId)
      })
      cdp.on('Network.webSocketHandshakeResponseReceived', e => {
        if (sockets.has(e.requestId) && e.response.status === 101) handshakes++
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
      if (expectQuiet) await page.getByRole('dialog', { name: 'When are you busy?' }).getByRole('button', { name: 'Not now' }).click()
      await expect.poll(() => handshakes, { timeout: 15_000 }).toBeGreaterThan(0)
      await expect(card(page, liveTitle)).toHaveCount(0)
      page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations++ })
      observers.push({ page, context, changes, handshakes: () => handshakes, navigations: () => navigations })
    }
    const live = await json(await app('/api/events', undefined, { ...draft, title: liveTitle, description: 'Live database event ' + runId }), 201, 'Live catalog write')
    for (const observer of observers) {
      await expect.poll(() => observer.changes.has(live.id), { timeout: 15_000 }).toBe(true)
      await expect(card(observer.page, liveTitle)).toBeVisible({ timeout: 15_000 })
      expect(observer.navigations()).toBe(0)
    }
    const stored = await admin.from('events').select('id').eq('id', live.id)
    expect(stored.error).toBeNull()
    expect(stored.data).toEqual([{ id: live.id }])
    pass('Both already-open independent browsers receive real WebSocket frames and render the PostgreSQL event without reload')
    const interrupted = observers[0]
    const before = interrupted.handshakes()
    await interrupted.context.setOffline(true)
    // Chromium's offline emulation alone does not necessarily close an existing
    // WebSocket; explicitly disconnect the real socket to model a broken link.
    await interrupted.page.evaluate(() => window.__acceptanceCatalogSocket.close())
    const missedTitle = 'Missed during disconnect ' + runId
    const missed = await json(await app('/api/events', undefined, { ...draft, title: missedTitle }), 201, 'Write during disconnection')
    await expect.poll(() => observers[1].changes.has(missed.id), { timeout: 15_000 }).toBe(true)
    expect(interrupted.changes.has(missed.id)).toBe(false)
    await interrupted.context.setOffline(false)
    await expect.poll(() => interrupted.handshakes(), { timeout: 20_000 }).toBeGreaterThan(before)
    await expect(card(interrupted.page, missedTitle)).toBeVisible({ timeout: 20_000 })
    expect(interrupted.navigations()).toBe(0)
    const missedRow = await admin.from('events').select('id').eq('id', missed.id)
    expect(missedRow.error).toBeNull()
    expect(missedRow.data).toEqual([{ id: missed.id }])
    pass('Disconnected browser reconnects and reconciles the missed PostgreSQL event without navigation')
    // The actual production form, not a synthetic API client, now creates an event.
    // A third independent browser avoids changing either observer's route or storage.
    const poster = await browser.newContext({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' })
    contexts.push(poster)
    const postingPage = await poster.newPage()
    const browserTitle = 'Browser posted workshop ' + runId
    await postingPage.goto(base + '/#post')
    const main = postingPage.locator('main')
    for (const [label, value] of Object.entries({
      'Event name': browserTitle, 'Host name': 'Disposable art club',
      'Description': 'Posted from the actual production form.',
      'Location': 'Library',
    })) await main.getByLabel(new RegExp('^' + label + '
      const title = `Concurrent ${number} ${runId}`
      return json(await app('/api/events', undefined, { ...draft, title }), 201, 'Concurrent catalog write')
    }))
    expect(new Set(concurrent.map(event => event.id)).size).toBe(3)
    for (const observer of observers) {
      for (const event of concurrent) {
        await expect.poll(() => observer.changes.has(event.id), { timeout: 15_000 }).toBe(true)
        await expect(card(observer.page, event.title)).toBeVisible({ timeout: 15_000 })
      }
      expect(observer.navigations()).toBe(0)
    }
    const rows = await admin.from('events').select('id').in('id', concurrent.map(event => event.id))
    expect(rows.error).toBeNull()
    expect(rows.data).toHaveLength(3)
    pass('Concurrent public writers converge on three database records in both connected browsers')
    return live
  } finally {
    await Promise.all(contexts.map(context => context.close()))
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
  const add = detail(page).locator('.sq-quiet-act .sq-plan-button, .sq-sticker-actions .sq-plan-button, .sq-plan-button').filter({ hasText: /^(Plan it|\+ Plan to attend)$/ })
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

/** Quiet production has the actual typed busy-time picker. Assert database
 * ownership and deletion rather than trusting a UI toast or local state. */
export async function verifyBusyTime({ a, c, admin, app, json, pass }) {
  const page = a.page
  console.log('CHECK: signed-in busy time picker in My Schedule')
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: /My Schedule/ }).click()
  await expect(page).toHaveURL(/#schedule$/)
  const days = page.locator('.sq-marks-left .sq-dayleaf')
  await expect(days).toHaveCount(7)
  await days.nth(1).click()
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true')
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const part = type => Number(parts.find(p => p.type === type).value)
  const date = new Date(Date.UTC(part('year'), part('month') - 1, part('day') + 1)).toISOString().slice(0, 10)
  // The shipped UI is busy-only: App intentionally omits onMode. Use the
  // visible form rather than a design-review-only Busy/Free control.
  const edit = page.getByRole('button', { name: 'Edit busy times', exact: true })
  await edit.click()
  const form = page.locator('.sq-busy-form')
  await expect(form).toHaveAccessibleName(/^Add busy time,/)
  for (const [label, hour] of [['Busy from', '10am'], ['until', '11am']]) {
    console.log('CHECK: choose busy time ' + label)
    await form.getByRole('button', { name: new RegExp('^' + label + ', ') }).click()
    const picker = form.getByRole('dialog', { name: label, exact: true })
    await picker.getByRole('button', { name: hour, exact: true }).click()
    await picker.getByRole('button', { name: ':00', exact: true }).click()
  }
  console.log('CHECK: save private busy time')
  await form.getByRole('button', { name: /^Add( another)?$/ }).click()
  async function rows() {
    const result = await admin.from('busy_times').select('user_id,busy_date,start_time,end_time,source').eq('user_id', a.id)
    expect(result.error).toBeNull()
    return result.data.map(row => ({ ...row, start_time: row.start_time.slice(0,5), end_time: row.end_time.slice(0,5) }))
  }
  console.log('CHECK: verify private database row')
  await expect.poll(rows, { timeout: 15_000 }).toEqual([{ user_id: a.id, busy_date: date, start_time: '10:00', end_time: '11:00', source: 'typed' }])
  const other = await json(await app('/api/me/busy', c.token), 200, 'Other account busy time')
  expect(other.busy).toEqual([])
  // Change pages without losing the authenticated session, then re-open the day.
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: 'Discover', exact: true }).click()
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: /My Schedule/ }).click()
  await days.nth(1).click()
  await edit.click()
  const remove = page.getByRole('button', { name: /^Free again / })
  await expect(remove).toHaveCount(1)
  console.log('CHECK: remove private busy time')
  await remove.click()
  await expect.poll(rows, { timeout: 15_000 }).toEqual([])
  pass('Production busy-time picker persists a private account row and removes it through the UI; another account sees nothing')
}
, 'i')).fill(value)
    // The default window is computed from the real campus clock, at least 30
    // minutes in the future, avoiding test-only manipulation of production dates.
    const postResponse = postingPage.waitForResponse(r =>
      new URL(r.url()).pathname === '/api/events' && r.request().method() === 'POST')
    await main.getByRole('button', { name: /Post event/i }).click()
    const response = await postResponse
    expect(response.status()).toBe(201)
    const posted = await response.json()
    expect(posted.title).toBe(browserTitle)
    expect(posted).not.toHaveProperty('editKey')
    if (expectQuiet) {
      await expect(postingPage).toHaveURL(new RegExp('#discover/events$'))
      const ticket = postingPage.locator('.sq-sticker-card:visible')
      await expect(ticket.getByRole('heading', { name: browserTitle, exact: true })).toBeVisible()
      await expect(ticket.getByRole('link', { name: 'Edit your event' })).toHaveCount(0)
    } else {
      await expect(postingPage.getByRole('status').filter({ hasText: 'to the shared catalog' })).toBeVisible()
    }
    for (const observer of observers) {
      await expect.poll(() => observer.changes.has(posted.id), { timeout: 15_000 }).toBe(true)
      await expect(card(observer.page, browserTitle)).toBeVisible({ timeout: 15_000 })
      expect(observer.navigations()).toBe(0)
    }
    const postedRows = await admin.from('events').select('id,title,event_date,start_time,end_time').eq('title', browserTitle)
    expect(postedRows.error).toBeNull()
    expect(postedRows.data).toHaveLength(1)
    expect(postedRows.data[0]).toMatchObject({ id: posted.id, title: browserTitle, event_date: posted.date })
    expect(postedRows.data[0].start_time.slice(0, 5)).toBe(posted.start)
    expect(postedRows.data[0].end_time.slice(0, 5)).toBe(posted.end)
    pass('Production Post form creates one actual database row and both independent browsers receive it')
    const concurrent = await Promise.all([1, 2, 3].map(async number => {
      const title = `Concurrent ${number} ${runId}`
      return json(await app('/api/events', undefined, { ...draft, title }), 201, 'Concurrent catalog write')
    }))
    expect(new Set(concurrent.map(event => event.id)).size).toBe(3)
    for (const observer of observers) {
      for (const event of concurrent) {
        await expect.poll(() => observer.changes.has(event.id), { timeout: 15_000 }).toBe(true)
        await expect(card(observer.page, event.title)).toBeVisible({ timeout: 15_000 })
      }
      expect(observer.navigations()).toBe(0)
    }
    const rows = await admin.from('events').select('id').in('id', concurrent.map(event => event.id))
    expect(rows.error).toBeNull()
    expect(rows.data).toHaveLength(3)
    pass('Concurrent public writers converge on three database records in both connected browsers')
    return live
  } finally {
    await Promise.all(contexts.map(context => context.close()))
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
  const add = detail(page).locator('.sq-quiet-act .sq-plan-button, .sq-sticker-actions .sq-plan-button, .sq-plan-button').filter({ hasText: /^(Plan it|\+ Plan to attend)$/ })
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

/** Quiet production has the actual typed busy-time picker. Assert database
 * ownership and deletion rather than trusting a UI toast or local state. */
export async function verifyBusyTime({ a, c, admin, app, json, pass }) {
  const page = a.page
  console.log('CHECK: signed-in busy time picker in My Schedule')
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: /My Schedule/ }).click()
  await expect(page).toHaveURL(/#schedule$/)
  const days = page.locator('.sq-marks-left .sq-dayleaf')
  await expect(days).toHaveCount(7)
  await days.nth(1).click()
  await expect(days.nth(1)).toHaveAttribute('aria-pressed', 'true')
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const part = type => Number(parts.find(p => p.type === type).value)
  const date = new Date(Date.UTC(part('year'), part('month') - 1, part('day') + 1)).toISOString().slice(0, 10)
  // The shipped UI is busy-only: App intentionally omits onMode. Use the
  // visible form rather than a design-review-only Busy/Free control.
  const edit = page.getByRole('button', { name: 'Edit busy times', exact: true })
  await edit.click()
  const form = page.locator('.sq-busy-form')
  await expect(form).toHaveAccessibleName(/^Add busy time,/)
  for (const [label, hour] of [['Busy from', '10am'], ['until', '11am']]) {
    console.log('CHECK: choose busy time ' + label)
    await form.getByRole('button', { name: new RegExp('^' + label + ', ') }).click()
    const picker = form.getByRole('dialog', { name: label, exact: true })
    await picker.getByRole('button', { name: hour, exact: true }).click()
    await picker.getByRole('button', { name: ':00', exact: true }).click()
  }
  console.log('CHECK: save private busy time')
  await form.getByRole('button', { name: /^Add( another)?$/ }).click()
  async function rows() {
    const result = await admin.from('busy_times').select('user_id,busy_date,start_time,end_time,source').eq('user_id', a.id)
    expect(result.error).toBeNull()
    return result.data.map(row => ({ ...row, start_time: row.start_time.slice(0,5), end_time: row.end_time.slice(0,5) }))
  }
  console.log('CHECK: verify private database row')
  await expect.poll(rows, { timeout: 15_000 }).toEqual([{ user_id: a.id, busy_date: date, start_time: '10:00', end_time: '11:00', source: 'typed' }])
  const other = await json(await app('/api/me/busy', c.token), 200, 'Other account busy time')
  expect(other.busy).toEqual([])
  // Change pages without losing the authenticated session, then re-open the day.
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: 'Discover', exact: true }).click()
  await page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: /My Schedule/ }).click()
  await days.nth(1).click()
  await edit.click()
  const remove = page.getByRole('button', { name: /^Free again / })
  await expect(remove).toHaveCount(1)
  console.log('CHECK: remove private busy time')
  await remove.click()
  await expect.poll(rows, { timeout: 15_000 }).toEqual([])
  pass('Production busy-time picker persists a private account row and removes it through the UI; another account sees nothing')
}
