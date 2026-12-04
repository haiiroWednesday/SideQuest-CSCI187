import { expect, test } from '@playwright/test'

test('Google consent preserves the signed-in tab and refreshes its busy times', async ({ page, context }) => {
  const app = 'http://127.0.0.1:5175'
  const session = 'fixture-sidequest-session-only'
  const row = { id: 'calendar-1', date: '2030-11-08', start: '09:47', end: '10:52', source: 'calendar' }
  let connected = false
  let imported = false
  let imports = 0
  await page.clock.install({ time: new Date('2030-11-08T16:00:00Z') })
  await page.route('**/api/auth/status', r => r.fulfill({ json: { enabled: true, accounts: true, groups: false } }))
  await page.route('**/api/auth/link-session', r => r.fulfill({ json: {
    userId: 'test-student', accessToken: session, expiresAt: Date.parse('2030-11-08T17:00:00Z'),
  } }))
  await page.route('**/api/me/**', route => {
    expect(route.request().headers().authorization).toBe('Bearer ' + session)
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: { plans: [], ideas: [], busy: imported ? [row] : [] } })
  })
  await page.route('**/api/google/**', route => {
    const path = new URL(route.request().url()).pathname
    expect(route.request().headers().authorization).toBe('Bearer ' + session)
    if (path.endsWith('/status')) return route.fulfill({ json: { calendar: { enabled: true, connected, exportEnabled: false } } })
    if (path.endsWith('/connect')) {
      expect(route.request().postDataJSON()).toEqual({ export: false })
      return route.fulfill({ json: { authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth?fixture=1' } })
    }
    if (path.endsWith('/import')) {
      expect(route.request().postDataJSON()).toEqual({ from: row.date, to: '2030-11-14' })
      imported = true
      imports++
      return route.fulfill({ json: { blocks: [row] } })
    }
    expect(path).toBe('/api/google/calendar/disconnect')
    connected = imported = false
    return route.fulfill({ json: { connected: false, revocationConfirmed: true } })
  })
  await context.route('https://accounts.google.com/**', async route => {
    connected = true
    await route.fulfill({ status: 302, headers: { location: app + '/#google/connected' } })
  })
  await page.goto(app + '/#access_token=' + session + '&type=magiclink')
  const open = async () => {
    await page.goto(app + '/#schedule')
    await page.getByRole('button', { name: 'Edit busy times', exact: true }).click()
    await page.getByRole('button', { name: 'Bring in a week of busy time' }).click()
  }
  await open()
  const consent = context.waitForEvent('page')
  await page.getByRole('link', { name: 'Connect Google Calendar' }).click()
  const callback = await consent
  await expect(callback.getByRole('heading', { name: 'Return to SideQuest' })).toBeVisible()
  // The return page names no button the panel no longer has (Dec 4 live take).
  await expect(callback.getByText('Close this tab and go back to your SideQuest tab.', { exact: false })).toBeVisible()
  await expect(callback.getByText('Check Google connection')).toHaveCount(0)
  expect(await callback.evaluate(() => window.opener === null)).toBe(true)
  await callback.close()
  // Back in the SideQuest tab: it checks with the server by itself and brings the week in once.
  await page.bringToFront()
  await expect(page.getByText('Brought in 1 busy time.')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Bring in this week' }).click()
  await expect(page.getByText('Brought in 1 busy time.')).toBeVisible()
  expect(imports).toBe(2)
  await expect(page.getByRole('list', { name: 'Imported Google busy times' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByText('09:47–10:52', { exact: false }).first()).toBeVisible()
  await page.goto(app + '/#discover')
  await open()
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click()
  await page.getByRole('group', { name: 'Disconnect Google' }).getByRole('button', { name: 'Disconnect' }).click()
  await expect(page.getByText('Google is disconnected.')).toBeVisible()
  await page.goto(app + '/#schedule')
  await expect(page.getByRole('heading', { name: 'My Schedule' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Imported Google busy times' })).toHaveCount(0)
})
