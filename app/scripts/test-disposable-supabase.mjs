/**
 * Real-provider integration suite. Runs ONLY against a freshly provisioned,
 * loopback Supabase instance. No production credentials or browser traces.
 * Admin credentials provision synthetic users only; the actual app receives
 * just its anonymous/publishable key, and all assertions use caller JWTs.
 */
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { createClient } from '@supabase/supabase-js'
import { chromium } from '@playwright/test'
import { verifyDatabaseCatalog, verifyAccountPlan, verifyGroupBrowser, verifyBusyTime } from './verify-database-catalog.mjs'
import { waitForOwnedStartup } from './owned-server-startup.mjs'

if (process.env.SQ_DISPOSABLE_SUPABASE !== 'true') {
  throw Error('Refusing to run outside an explicitly disposable Supabase environment.')
}
function localOrigin(value) {
  const url = new URL(value)
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('Integration tests require a plain loopback origin.')
  }
  return url.origin
}
const supabase = localOrigin(process.env.SQ_TEST_SUPABASE_URL)
const mail = localOrigin(process.env.SQ_TEST_MAIL_URL)
const anon = process.env.SQ_TEST_ANON_KEY
const adminKey = process.env.SQ_TEST_ADMIN_KEY
if (!anon || !adminKey || anon === adminKey) throw Error('Separate fixture keys required.')
const base = 'http://127.0.0.1:3317'
const runId = randomUUID().slice(0, 8)
const admin = createClient(supabase, adminKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})
// Prevent any test-only privileged value from reaching the actual Node app.
const server = spawn(process.execPath, ['dist-server/index.js'], {
  env: {
    PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '',
    NODE_ENV: 'production', PORT: '3317',
    SUPABASE_URL: supabase, SUPABASE_PUBLISHABLE_KEY: anon,
    SIDEQUEST_GROUPS_ENABLED: 'true', SIDEQUEST_AUTH_EMAIL_ENABLED: 'true',
    SIDEQUEST_AUTH_ALLOW_SIGNUP: 'false', SIDEQUEST_PUBLIC_GROUP_LOGIN: 'true',
    SIDEQUEST_AUTH_ALLOWED_DOMAINS: 'scu.edu', SIDEQUEST_PUBLIC_ORIGIN: base,
    SIDEQUEST_ACCOUNTS_ENABLED: 'true',
    SIDEQUEST_POST_AUTH_REQUIRED: process.argv.includes('--verified-posting-only') || process.argv.includes('--diagnose-authenticated-retry') ? 'true' : 'false',
  },
  stdio: ['ignore', 'pipe', 'ignore'],
})
const ownedStartup = waitForOwnedStartup(server, 'SideQuest listening on port 3317')
let browser
let passed = 0
function pass(label) { passed++; console.log('PASS: ' + label) }
function check(value, message) { if (!value) throw Error(message) }
async function request(url, { token, key, body, method, origin } = {}) {
  return fetch(url, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    redirect: 'error',
    headers: {
      ...(key ? { apikey: key } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(origin ? { Origin: origin } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20_000),
  })
}
const app = (path, token, body) => request(base + path, { token, body, origin: base })
const appMethod = (path, token, method, body) => request(base + path, { token, method, body, origin: base })
const rpc = (name, token, body) => request(supabase + '/rest/v1/rpc/' + name, {
  key: anon, token: token ?? anon, body,
})
async function expectStatus(response, code, label) {
  if (response.status !== code) throw Error(label + ': expected ' + code + ', received ' + response.status)
  return response
}
async function json(response, code, label) {
  return (await expectStatus(response, code, label)).json()
}
async function denied(response, label) {
  if (![401, 403, 404].includes(response.status)) throw Error(label + ': expected access denial, received ' + response.status)
}
async function waitForServer() {
  await ownedStartup
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + '/api/auth/status', { signal: AbortSignal.timeout(1000) })).ok) return
    } catch { /* startup */ }
    if (server.exitCode !== null) throw Error('Built SideQuest server exited during startup.')
    await delay(500)
  }
  throw Error('Built SideQuest server did not start.')
}
async function provision(role) {
  const email = 'sq-' + role + '-' + runId + '@scu.edu'
  const { data, error } = await admin.auth.admin.createUser({
    email, password: randomUUID() + 'aA1!', email_confirm: true,
  })
  check(!error && data.user?.id, 'Could not provision disposable ' + role + ' account.')
  return { email, id: data.user.id }
}
async function readCode(email) {
  for (let i = 0; i < 40; i++) {
    const inbox = await json(await request(mail + '/api/v1/messages'), 200, 'Mailpit inbox')
    const match = inbox.messages?.find(m => m.To?.some(t => t.Address === email))
    if (match) {
      const message = await json(await request(mail + '/api/v1/message/' + encodeURIComponent(match.ID)), 200, 'Mailpit message')
      const code = (String(message.Text ?? '') + ' ' + String(message.HTML ?? '')).match(/SideQuest test code:\s*(\d{6,8})/)
      check(code, 'OTP email did not contain the configured code.')
      return code[1]
    }
    await delay(500)
  }
  throw Error('No local OTP email arrived.')
}
async function signIn(identity, designed) {
  const context = await browser.newContext()
  const page = await context.newPage()
  console.log('Checking current login UI for a disposable account.')
  if (designed) {
    await page.goto(base + '/#discover')
    await page.getByRole('dialog', { name: 'When are you busy?' }).getByRole('button', { name: 'Not now' }).click()
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('dialog', { name: 'Account' }).getByRole('link', { name: 'Sign in' }).click()
  } else {
    await page.goto(base + '/#login')
  }
  await page.getByLabel('SCU email address', { exact: true }).fill(identity.email)
  await page.getByRole('button', { name: 'Send code', exact: true }).click()
  await page.getByLabel('Verification code', { exact: true }).waitFor()
  await page.getByLabel('Verification code', { exact: true }).fill(await readCode(identity.email))
  // This response is intercepted only in the test harness; never log its body.
  const verified = page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/verify-code')
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  const response = await verified
  check(response.status() === 200, 'Real OTP verification failed.')
  const session = await response.json()
  check(session.userId === identity.id && typeof session.accessToken === 'string', 'Auth returned the wrong identity.')
  // Accounts-enabled login lands on My Schedule, not Groups.
  // Exercise the real navigation before asserting the browser's authenticated group request.
  await page.waitForURL(/#schedule$/)
  const [req] = await Promise.all([
    page.waitForRequest(r => new URL(r.url()).pathname === '/api/groups' && r.method() === 'GET'),
    page.getByRole('navigation', { name: 'SideQuest primary' }).getByRole('link', { name: 'Groups', exact: true }).click(),
  ])
  check((await req.allHeaders()).authorization === 'Bearer ' + session.accessToken, 'Browser failed to forward its own issued JWT.')
  await page.getByRole('heading', { name: 'Your group outings' }).waitFor()
  const persisted = await page.evaluate(token => [...Object.values(localStorage), ...Object.values(sessionStorage)].some(v => v.includes(token)), session.accessToken)
  check(!persisted, 'Session token was persisted in browser storage.')
  pass('Real email OTP and browser Authorization header for a distinct account')
  return { ...identity, token: session.accessToken, expiresAt: session.expiresAt, context, page }
}

// Test the actual calendar persistence boundary independently of the external
// provider. All rows and caller JWTs belong to the disposable Supabase instance.
async function verifyCalendarDatabase(a, c, date) {
  const payload = { p_from: date, p_to: date, p_blocks: [
    { date, start: '09:47', end: '10:52' },
    { date, start: '10:30', end: '11:00' },
  ] }
  const readRows = async () => {
    const result = await admin.from('busy_times').select('id,user_id,busy_date,start_time,end_time,source')
      .in('user_id', [a.id, c.id]).order('id')
    check(!result.error, 'Calendar fixture database read failed.')
    return result.data
  }
  const refresh = (token, body) => rpc('sidequest_refresh_calendar_busy', token, body)
  await expectStatus(await app('/api/me/busy', c.token, { date, start: '12:00', end: '13:00', source: 'typed' }), 201, 'Other owner typed fixture')
  const before = await readRows()
  check(before.length === 1 && before[0].user_id === c.id, 'Unexpected initial calendar fixture rows.')
  check((await refresh(a.token, payload)).ok, 'Real calendar refresh failed.')
  const saved = await readRows()
  const own = saved.filter(row => row.user_id === a.id)
  check(own.length === 2 && own.every(row => row.source === 'calendar'), 'Calendar rows were not persisted for the authenticated owner.')
  check(own.some(row => row.start_time.slice(0,5) === '09:47' && row.end_time.slice(0,5) === '10:52'), 'Exact-minute calendar data was rounded.')
  check(JSON.stringify(saved.filter(row => row.user_id === c.id)) === JSON.stringify(before), 'Calendar refresh affected another account.')
  check((await refresh(a.token, payload)).ok, 'Repeat calendar refresh failed.')
  check(JSON.stringify(await readRows()) === JSON.stringify(saved), 'Repeated refresh changed stable row IDs.')
  const invalid = { ...payload, p_blocks: [payload.p_blocks[0], { date, start: '11:00', end: '10:00' }] }
  check(!(await refresh(a.token, invalid)).ok, 'Invalid interval was accepted.')
  check(JSON.stringify(await readRows()) === JSON.stringify(saved), 'Failed transaction changed previously saved rows.')
  await denied(await refresh(undefined, payload), 'Anonymous calendar refresh')
  check((await refresh(a.token, { ...payload, p_blocks: [] })).ok, 'Calendar empty refresh failed.')
  check(JSON.stringify(await readRows()) === JSON.stringify(before), 'Calendar cleanup touched the wrong owner or source.')
  await expectStatus(await request(base + '/api/me/busy?id=' + encodeURIComponent(before[0].id), { token: c.token, method: 'DELETE', origin: base }), 204, 'Clean calendar fixture')
  pass('Actual PostgREST calendar refresh preserves exact minutes, stable identities, atomic rollback and account ownership')
}

async function runAccountChecks(liveEvent, uiOnly, designed) {
  const users = await Promise.all(['organizer', 'member', 'outsider', 'concurrency'].map(provision))
  const a = await signIn(users[0], designed)
  const b = await signIn(users[1], designed)
  const c = await signIn(users[2], designed)
  const d = await signIn(users[3], designed)
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  const event = await json(await app('/api/events', undefined, {
    title: 'Disposable integration event ' + runId, hostName: 'SideQuest testing',
    description: 'Synthetic event for disposable integration tests only.',
    location: 'Fixture campus', date, start: '14:00', end: '15:00',
  }), 201, 'Public catalog write')
  const catalog = await json(await app('/api/events'), 200, 'Public catalog read')
  check(catalog.some(e => e.id === event.id), 'Real catalog did not persist the event.')
  pass('Public anonymous catalog still works against real Supabase')
  // Shared editing remains disabled even though local demo editing is available.
  check(!Object.hasOwn(event, 'editKey'), 'Shared POST returned an edit capability during the security hold.')
  const titleBefore = event.title
  const changes = { title: 'Unexpected edit ' + runId, hostName: event.hostName, description: event.description,
    location: event.location, date: event.date, start: event.start, end: event.end }
  const refused = await fetch(base + '/api/events?id=' + encodeURIComponent(event.id), {
    method: 'PATCH', redirect: 'error', headers: { Origin: base, 'Content-Type': 'application/json', 'X-SideQuest-Edit-Key': 'a'.repeat(64) },
    body: JSON.stringify(changes), signal: AbortSignal.timeout(20_000),
  })
  await expectStatus(refused, 503, 'Shared edit refused while atomic ownership is unimplemented')
  for (const token of [anon, a.token, c.token]) {
    await denied(await request(supabase + '/rest/v1/events?id=eq.' + event.id, {
      key: anon, token, method: 'PATCH', body: { title: changes.title },
    }), 'Direct event UPDATE must remain denied')
  }
  const still = await admin.from('events').select('id,title').eq('id', event.id).single()
  check(!still.error && still.data.title === titleBefore, 'A refused shared edit changed the database.')
  pass('Shared editing hold verified through the actual API, browser catalog and PostgreSQL permissions')
  await verifyAccountPlan({ page: a.page, otherUserId: c.id, userId: a.id, event, admin, pass })
  await verifyPersonalPersistence(a, c, event)
  await verifyGroupBrowser({ a, b, c, event: liveEvent, app, json, pass })
  // Keep the concurrent organizer on a separate production rate budget.
  await verifyConcurrentGroupWrites(d, b, c, event)
  if (!uiOnly) await verifyCalendarDatabase(a, c, date)
  if (uiOnly) {
    await verifyBusyTime({ a, c, admin, app, json, pass })
    console.log('CHECK: account-panel sign-out and actual provider revocation')
    await a.page.getByRole('button', { name: /^Account, signed in as / }).click()
    const response = a.page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/sign-out')
    await a.page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click()
    const revoked = await response
    check(revoked.status() === 200 && (await revoked.json()).revoked === true, 'Account-panel revocation not confirmed.')
    await a.page.getByRole('status').filter({ hasText: 'Signed out of this session.' }).waitFor()
    await denied(await app('/api/me', a.token), 'Old account-panel session')
    await denied(await rpc('sidequest_group_list', a.token, {}), 'Old account-panel direct RPC')
    pass('Redesigned account panel signs out and revokes the provider session')
    return
  }
  // All account creation and password sign-in use only the disposable loopback stack.
  const outsideEmail = 'sq-outside-' + runId + '@example.test'
  const outsidePassword = randomUUID() + 'aA1!'
  const outside = await admin.auth.admin.createUser({ email: outsideEmail, password: outsidePassword, email_confirm: true })
  check(!outside.error && outside.data.user?.id, 'Could not provision outside-domain fixture.')
  const outsideClient = createClient(supabase, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const outsideLogin = await outsideClient.auth.signInWithPassword({ email: outsideEmail, password: outsidePassword })
  check(!outsideLogin.error && outsideLogin.data.session?.access_token, 'Outside-domain fixture did not get a real JWT.')
  const outsideToken = outsideLogin.data.session.access_token
  await denied(await rpc('sidequest_group_create', outsideToken, { p_event_id: event.id }), 'Outside-domain direct RPC create')
  await denied(await rpc('sidequest_group_list', outsideToken, {}), 'Outside-domain direct RPC list')
  await denied(await app('/api/groups', outsideToken), 'Outside-domain Node gateway')
  pass('Real verified outside-domain JWT cannot bypass the group allowlist')
  const plan = await json(await app('/api/groups', a.token, { eventId: event.id }), 201, 'Create group')
  const path = '/api/groups/' + plan.id
  const act = (user, revision, action, extra = {}) => app(path + '/actions', user.token, {
    expectedRevision: revision, action, ...extra,
  })
  const directRead = token => rpc('sidequest_group_read', token, { p_plan_id: plan.id })
  await denied(await app(path), 'Missing bearer')
  await denied(await app(path, c.token), 'Outsider read')
  await denied(await directRead(c.token), 'Outsider direct PostgREST read')
  await denied(await directRead(undefined), 'Anonymous direct RPC')
  const tampered = a.token.slice(0, -8) + 'AAAAAAAA'
  await denied(await app(path, tampered), 'Tampered JWT')
  await denied(await directRead(tampered), 'Tampered direct JWT')
  const list = await json(await app('/api/groups', c.token), 200, 'Outsider list')
  check(!list.some(p => p.id === plan.id), 'Outsider could enumerate a private plan.')
  for (const token of [undefined, a.token, b.token, c.token]) {
    for (const table of ['group_plans', 'group_participants', 'group_invitations']) {
      const url = supabase + '/rest/v1/' + table
      await denied(await request(url, { key: anon, token: token ?? anon }), 'Direct private table SELECT')
      const filter = table === 'group_plans' ? '?id=eq.' + plan.id : '?plan_id=eq.' + plan.id
      await denied(await request(url + filter, { key: anon, token: token ?? anon, method: 'DELETE' }), 'Direct private table DELETE')
      await denied(await request(url + filter, { key: anon, token: token ?? anon, method: 'PATCH',
        body: table === 'group_plans' ? { status: 'cancelled' } : table === 'group_participants'
          ? { response: 'works' } : { expires_at: '2099-01-01T00:00:00Z' } }), 'Direct private table UPDATE')
    }
  }
  pass('Signed JWTs, outsider isolation, anonymous RPC denial, direct-table denial')
  const invite = await json(await act(a, 0, 'invite', { inviteeId: b.id }), 200, 'Invite member')
  check(invite.participants.length === 0 && invite.invitations.includes(b.id), 'Invite implicitly created membership.')
  const missing = randomUUID()
  const blind = await json(await act(a, 1, 'invite', { inviteeId: missing }), 200, 'Invite unknown UUID')
  check(blind.participants.length === 0 && blind.invitations.includes(missing), 'Account existence changed invitation behavior.')
  await json(await act(a, 2, 'remove', { inviteeId: missing }), 200, 'Revoke unknown UUID')
  const pending = await json(await directRead(b.token), 200, 'Pending recipient direct read')
  check(pending.participants.length === 0 && pending.invitations.length === 1, 'Pending recipient saw another member.')
  await denied(await act(b, 3, 'respond', { response: 'works' }), 'Respond before acceptance')
  const accepted = await json(await act(b, 3, 'accept'), 200, 'Accept')
  check(accepted.participants[0]?.response === null, 'Acceptance implicitly consented to attendance.')
  pass('Invitation consent and account-enumeration resistance on real PostgREST')
  const note = '🦋'.repeat(280)
  const conditional = await json(await act(b, 4, 'respond', { response: 'if', condition: note }), 200, '280 code points')
  check(conditional.participants.find(m => m.userId === b.id)?.ifCondition === note, 'If note owner projection incorrect.')
  const organizer = await json(await app(path, a.token), 200, 'Organizer read')
  const directOrganizer = await json(await directRead(a.token), 200, 'Organizer direct RPC')
  for (const view of [organizer, directOrganizer]) {
    check(view.participants.find(m => m.userId === b.id)?.ifCondition === note, 'If note not shared with the organizer.')
  }
  await expectStatus(await act(b, 5, 'respond', { response: 'if', condition: '🦋'.repeat(281) }), 400, '281 code points')
  await expectStatus(await act(b, 4, 'respond', { response: 'works' }), 409, 'Stale revision')
  await expectStatus(await act(a, 5, 'confirm'), 400, 'Conditional is not consent')
  pass('Unicode boundary, shared If notes and stale revisions with real provider')
  await json(await act(a, 5, 'invite', { inviteeId: c.id }), 200, 'Invite third account')
  const declined = await json(await act(c, 6, 'decline'), 200, 'Decline')
  check(declined === null, 'Decline returned private plan details.')
  await denied(await directRead(c.token), 'Declined direct access')
  const noNote = await json(await act(b, 7, 'respond', { response: 'if' }), 200, 'If without note')
  check(noNote.participants.find(m => m.userId === b.id)?.ifCondition === null,
    'Optional note was not cleared.')
  await expectStatus(await act(a, 8, 'confirm'), 400, 'If without note remains tentative')
  await json(await act(b, 8, 'respond', { response: 'works' }), 200, 'Explicit Works')
  const confirmed = await json(await act(a, 9, 'confirm'), 200, 'Confirm')
  check(confirmed.status === 'confirmed', 'Plan failed to confirm.')
  pass('Decline removes access and confirmation requires explicit Works')
  const capacity = await json(await app('/api/groups', a.token, { eventId: event.id }), 201, 'Create capacity fixture')
  const capAction = (revision, action, extra = {}) => app('/api/groups/' + capacity.id + '/actions', a.token,
    { expectedRevision: revision, action, ...extra })
  // The agreed capacity is twelve people including the organizer.
  // Keep this independent of the implementation constants to catch regressions.
  const expectedInviteeLimit = 11
  for (let i = 0; i < expectedInviteeLimit; i++) {
    const updated = await json(await capAction(i, 'invite', { inviteeId: randomUUID() }), 200, 'Valid invitation slot')
    check(updated.invitations.length === i + 1 && updated.revision === i + 1, 'Invitation count or revision did not advance.')
  }
  await expectStatus(await capAction(expectedInviteeLimit, 'invite', { inviteeId: randomUUID() }), 400, '12th invitee (13th person)')
  const full = await json(await app('/api/groups/' + capacity.id, a.token), 200, 'Read full plan')
  check(full.invitations.length === expectedInviteeLimit && full.revision === expectedInviteeLimit, 'Rejected invitation changed the plan.')
  const cancelled = await json(await capAction(expectedInviteeLimit, 'cancel'), 200, 'Cancel capacity fixture')
  check(cancelled.status === 'cancelled' && cancelled.invitations.length === 0, 'Cancellation did not clear invitations.')
  pass('Twelve-person limit including organizer and cancellation enforced by real SQL')
  // Supabase logout revokes session/refresh credentials, but the old signed
  // access token can still be within its expiry. RPC session guard must deny.
  // Warm the personal API and create a private row before logging out.
  await expectStatus(await app('/api/me', b.token), 200, 'Active personal API before logout')
  await expectStatus(await app('/api/me/busy', b.token, { date, start: '10:00', end: '11:00', source: 'typed' }), 201, 'Create personal busy fixture')
  const revoked = b.page.waitForResponse(r =>
    new URL(r.url()).pathname === '/api/auth/sign-out' && r.request().method() === 'POST')
  await b.page.getByRole('button', { name: 'Sign out', exact: true }).click()
  const logout = await revoked
  check(logout.status() === 200 && (await logout.json()).revoked === true,
    'Application did not confirm provider logout.')
  await b.page.getByRole('status').filter({ hasText: 'Signed out of this session.' }).waitFor()
  await b.page.getByLabel('SCU email address', { exact: true }).waitFor()
  check(await b.page.getByRole('button', { name: 'Sign out', exact: true }).count() === 0,
    'Logged-out tab still offers a private session.')
  await expectStatus(await app(path, a.token), 200, 'Organizer remains signed in')
  await expectStatus(await app('/api/groups', c.token), 200, 'Unrelated session unaffected')
  await denied(await directRead(b.token), 'Logged-out token direct RPC')
  await denied(await app(path, b.token), 'Logged-out token app gateway')
  await denied(await rpc('sidequest_group_list', b.token, {}), 'Logged-out token direct list')
  pass('UI sign-out revokes the actual provider session and blocks its still-unexpired signed token')
  await denied(await app('/api/me', b.token), 'Revoked personal API read')
  await denied(await app('/api/me/busy', b.token, { date, start: '12:00', end: '13:00', source: 'typed' }), 'Revoked personal API write')
  for (const table of ['profiles', 'my_plans', 'someday_ideas', 'busy_times']) {
    const rows = await json(await request(supabase + '/rest/v1/' + table, { key: anon, token: b.token }), 200, 'Revoked direct personal table read')
    check(Array.isArray(rows) && rows.length === 0, 'Revoked token exposed personal rows.')
  }
  await denied(await request(supabase + '/rest/v1/busy_times', { key: anon, token: b.token, body: { busy_date: date, start_time: '12:00', end_time: '13:00', source: 'typed' } }), 'Revoked direct busy insert')
  await expectStatus(await app('/api/me', c.token), 200, 'Unrelated personal session still works')
  pass('Still-valid revoked JWT cannot read or write personal data via Node or PostgREST')
  const deletion = await admin.auth.admin.deleteUser(b.id)
  check(!deletion.error, 'Disposable account deletion failed.')
  const after = await json(await app(path, a.token), 200, 'Plan after member deletion')
  check(after.status === 'cancelled' && after.revision === 11 && after.participants.length === 0,
    'Deleted participant did not invalidate confirmed plan and advance revision.')
  await denied(await directRead(b.token), 'Deleted account direct RPC')
  pass('Real Auth account deletion, FK cascade and confirmation invalidation')
  // Preserve the existing member-deletion case, then exercise organizer
  // deletion with a different plan that still has a live accepted member.
  const owned = await json(await app('/api/groups', a.token, { eventId: event.id }), 201, 'Create organizer-deletion fixture')
  const ownedPath = '/api/groups/' + owned.id
  const ownedAction = (user, revision, action, extra = {}) => app(ownedPath + '/actions', user.token,
    { expectedRevision: revision, action, ...extra })
  await json(await ownedAction(a, 0, 'invite', { inviteeId: c.id }), 200, 'Invite surviving member')
  await json(await ownedAction(c, 1, 'accept'), 200, 'Accept organizer-deletion fixture')
  const withPending = await json(await ownedAction(a, 2, 'invite', { inviteeId: randomUUID() }), 200, 'Leave pending invitation')
  check(withPending.participants.some(m => m.userId === c.id) && withPending.invitations.length === 1,
    'Organizer-deletion fixture must contain both membership and invitation.')
  await expectStatus(await app(ownedPath, c.token), 200, 'Accepted member read before organizer deletion')
  const removeOrganizer = await admin.auth.admin.deleteUser(a.id)
  check(!removeOrganizer.error, 'Disposable organizer deletion failed.')
  await denied(await directRead(a.token), 'Deleted organizer direct RPC')
  await denied(await app(ownedPath, c.token), 'Surviving member cannot read deleted plan')
  await denied(await rpc('sidequest_group_read', c.token, { p_plan_id: owned.id }), 'Surviving member direct RPC denied')
  const survivingList = await json(await app('/api/groups', c.token), 200, 'Surviving account remains usable')
  check(!survivingList.some(p => p.id === owned.id), 'Deleted organizer plan remains in surviving member list.')
  const survivingCatalog = await json(await app('/api/events'), 200, 'Public catalog after organizer deletion')
  check(survivingCatalog.some(e => e.id === event.id), 'Organizer deletion removed the public event.')
  pass('Organizer deletion removes group access without deleting other accounts or the event')
  // Use an actual issued access token, not a mocked expiry claim. The local
  // Auth configuration issues 180-second JWTs. Outsider C remains signed in;
  // list is accessible now, then both gateways must reject after its expiry.
  await expectStatus(await app('/api/groups', c.token), 200, 'Valid live session before natural expiry')
  const remaining = c.expiresAt - Date.now()
  check(remaining <= 185_000, 'Fixture Auth did not honor the short JWT lifetime.')
  console.log('Waiting for the disposable issued JWT to expire naturally.')
  await delay(Math.max(0, remaining) + 2000)
  await denied(await app('/api/groups', c.token), 'Naturally expired JWT via application')
  await denied(await rpc('sidequest_group_list', c.token, {}), 'Naturally expired JWT via direct PostgREST')
  pass('Actual issued access token expires and loses both application and RPC access')
}

async function verifyPersonalPersistence(owner, outsider, event) {
  const profile = await json(await appMethod('/api/me/profile', owner.token, 'PUT', { displayName: 'Test ' + runId }), 200, 'Update profile')
  check(profile.displayName === 'Test ' + runId, 'Profile response did not persist the name.')
  const profileRow = await admin.from('profiles').select('id,display_name').eq('id', owner.id).single()
  check(!profileRow.error && profileRow.data.display_name === profile.displayName, 'Profile database row differs.')
  const other = await json(await app('/api/me', outsider.token), 200, 'Other account snapshot')
  check(other.profile?.displayName !== profile.displayName, 'Profile leaked to another account.')

  const item = await json(await app('/api/me/someday', owner.token, { title: 'Idea ' + runId, note: 'Initial', source: 'typed' }), 201, 'Create idea')
  const path = '/api/me/someday?id=' + encodeURIComponent(item.id)
  await expectStatus(await appMethod(path, outsider.token, 'PATCH', { title: 'Unauthorized' }), 404, 'Other account edits idea')
  for (const patch of [{ title: 'Edited ' + runId, note: 'Changed' }, { status: 'deferred' }, { status: 'ready', eventId: event.id }, { status: 'completed' }]) {
    await json(await appMethod(path, owner.token, 'PATCH', patch), 200, 'Update idea')
  }
  const stored = await admin.from('someday_ideas').select('user_id,title,note,status,event_id').eq('id', item.id).single()
  check(!stored.error && stored.data.user_id === owner.id && stored.data.title === 'Edited ' + runId && stored.data.note === 'Changed' && stored.data.status === 'completed' && stored.data.event_id === event.id, 'Idea lifecycle did not persist correctly.')
  const outsidersIdeas = await json(await app('/api/me/someday', outsider.token), 200, 'Other account ideas')
  check(!outsidersIdeas.ideas.some(idea => idea.id === item.id), 'Idea leaked to another account.')
  await expectStatus(await appMethod(path, owner.token, 'DELETE'), 204, 'Delete idea')
  const removed = await admin.from('someday_ideas').select('id').eq('id', item.id)
  check(!removed.error && removed.data.length === 0, 'Deleted idea remains in database.')
  pass('Profile and Someday lifecycle persist in PostgreSQL and remain isolated between accounts')
}

// Diagnostic, not a passing idempotency guarantee. The proxy drains the first
// successful response, then breaks the client connection before forwarding it.
async function diagnoseLostPostResponse(token) {
  const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  const title = 'Retry diagnostic ' + runId
  const draft = { title, hostName: 'Disposable tester', description: 'Isolated retry diagnostic', location: 'Fixture campus', date, start: '14:00', end: '15:00' }
  let upstreamStatus = 0
  const proxy = createServer(async (req, res) => {
    try {
      const parts = []
      for await (const part of req) parts.push(part)
      const response = await fetch(base + '/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base, ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: Buffer.concat(parts) })
      upstreamStatus = response.status
      await response.arrayBuffer()
      res.destroy()
    } catch { res.destroy() }
  })
  await new Promise((resolve, reject) => { proxy.once('error', reject); proxy.listen(0, '127.0.0.1', resolve) })
  try {
    const address = proxy.address()
    let lost = false
    try { await fetch(`http://127.0.0.1:${address.port}/`, { method: 'POST', body: JSON.stringify(draft) }) } catch { lost = true }
    check(lost && upstreamStatus === 201, 'Did not reproduce a lost response after a successful upstream insertion.')
    const before = await admin.from('events').select('id').eq('title', title)
    check(!before.error && before.data.length === 1, 'First committed record was not independently verified.')
    const retry = await json(await app('/api/events', token, draft), 201, 'Retry uncertain event post')
    const after = await admin.from('events').select('id').eq('title', title)
    check(!after.error && after.data.length === 2 && after.data.some(row => row.id === retry.id) && before.data[0].id !== retry.id, 'Expected duplicate was not observed; revisit the diagnostic.')
    console.log('DEFECT: ' + (token ? 'verified-account ' : '') + 'retry after a lost successful response created two distinct event records')
  } finally { await new Promise(resolve => proxy.close(resolve)) }
}

async function verifyConcurrentGroupWrites(owner, first, second, event) {
  const plan = await json(await app('/api/groups', owner.token, { eventId: event.id }), 201, 'Create concurrent group')
  const path = '/api/groups/' + plan.id
  const action = (token, body) => app(path + '/actions', token, body)
  const invited = await json(await action(owner.token, { expectedRevision: 0, action: 'invite', inviteeId: first.id }), 200, 'Invite concurrent member')
  await json(await action(first.token, { expectedRevision: invited.revision, action: 'accept' }), 200, 'Accept concurrent member')
  const responses = await Promise.all([
    action(first.token, { expectedRevision: 2, action: 'respond', response: 'works' }),
    action(owner.token, { expectedRevision: 2, action: 'invite', inviteeId: second.id }),
  ])
  check(responses.map(response => response.status).sort().join(',') === '200,409', 'Concurrent group writes did not produce one winner and one conflict.')
  const actual = await json(await app(path, owner.token), 200, 'Read concurrent group')
  check(actual.revision === 3, 'Concurrent writes advanced the revision incorrectly.')
  check((actual.participants.some(person => person.userId === first.id && person.response === 'works') ? 1 : 0) + (actual.invitations.includes(second.id) ? 1 : 0) === 1, 'Concurrent write state did not match exactly one winner.')
  pass('Concurrent authenticated group changes produce one committed revision and one conflict')
}

// Only after the approved-for-fixture posting policy has been applied to the same disposable DB.
// The actual built app, OTP email, JWT, PostgREST and SQL policy all participate.
async function verifyAuthenticatedPosting() {
  const config = await json(await app('/api/catalog'), 200, 'Protected catalog configuration')
  check(config.shared === true && config.postingRequiresSignIn === true, 'Verified posting not enabled.')
  const initial = await json(await app('/api/events'), 200, 'Guest catalog read')
  check(Array.isArray(initial), 'Guest cannot read the catalog.')
  const date = new Date(Date.now()+3*86400000).toISOString().slice(0,10)
  const draft = { title:'Denied posting '+runId, hostName:'Disposable club', description:'Policy acceptance', location:'Library', date, start:'10:00', end:'11:00' }
  const row = { title:draft.title, host_name:draft.hostName, description:draft.description, location:draft.location, event_date:date, start_time:draft.start, end_time:draft.end }
  const direct = token => request(supabase+'/rest/v1/events',{key:anon,token:token??anon,body:row})
  await expectStatus(await app('/api/events',undefined,draft),401,'Guest Node post')
  await denied(await direct(undefined),'Guest direct insert')
  const guestRead = await request(supabase+'/rest/v1/events?select=id&limit=1',{key:anon,token:anon})
  await expectStatus(guestRead,200,'Guest direct read')
  pass('Guest reads succeed but both Node and direct PostgREST writes are refused')

  const actor = await provision('verified-poster')
  const context = await browser.newContext({viewport:{width:390,height:900},reducedMotion:'reduce'})
  try {
    const page = await context.newPage()
    await page.goto(base+'/#post')
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor()
    check(await page.locator('.event-form').count()===0,'Guest can access event form.')
    await page.getByLabel('SCU email address',{exact:true}).fill(actor.email)
    await page.getByRole('button',{name:'Send code',exact:true}).click()
    await page.getByLabel('Verification code',{exact:true}).fill(await readCode(actor.email))
    const verified=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/verify-code')
    await page.getByRole('button',{name:'Verify',exact:true}).click()
    const sessionResponse=await verified
    check(sessionResponse.status()===200,'OTP verification failed.')
    const session=await sessionResponse.json()
    check(session.userId===actor.id && typeof session.accessToken==='string','Wrong verified actor.')
    await page.getByRole('heading',{name:'Post an event',exact:true}).waitFor()
    const title='Verified browser workshop '+runId
    const main=page.locator('main')
    for(const [label,value] of Object.entries({'Event name':title,'Host name':'Disposable club','Description':'Real OTP and authenticated posting acceptance.','Location':'Library'})) {
      await main.getByLabel(new RegExp('^'+label+'$','i')).fill(value)
    }
    const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/events' && r.request().method()==='POST')
    await main.getByRole('button',{name:/Post event/i}).click()
    const response=await pending
    check(response.status()===201,'Verified browser post failed: '+response.status())
    check((await response.request().allHeaders()).authorization==='Bearer '+session.accessToken,'Browser failed to forward its active token.')
    const event=await response.json()
    check(event.title===title && !('editKey' in event),'Unexpected posting response.')
    const saved=await admin.from('events').select('id,title').eq('title',title)
    check(!saved.error && saved.data?.length===1 && saved.data[0].id===event.id,'Expected exactly one persisted row.')
    const catalog=await json(await app('/api/events'),200,'Guest reads verified post')
    check(catalog.some(e=>e.id===event.id),'Guest cannot retrieve verified post.')
    const independent=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'})
    try {
      const observer=await independent.newPage()
      await observer.goto(base+'/#discover/events')
      await observer.getByRole('button',{name:'View details for '+title,exact:true}).waitFor({timeout:20000})
    } finally { await independent.close() }
    check(!await page.evaluate(token=>[...Object.values(localStorage),...Object.values(sessionStorage)].some(v=>v.includes(token)),session.accessToken),'Token persisted to browser storage.')
    pass('Guest Post opens real OTP; verified phone form writes one row visible in independent public browser')

    if (process.argv.includes('--diagnose-authenticated-retry')) await diagnoseLostPostResponse(session.accessToken)

    const email='sq-verified-post-outside-'+runId+'@example.test',password=randomUUID()+'aA1!'
    const outside=await admin.auth.admin.createUser({email,password,email_confirm:true})
    check(!outside.error && outside.data.user?.id,'Could not create outside-domain fixture.')
    const outsideClient=createClient(supabase,anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
    const outsideLogin=await outsideClient.auth.signInWithPassword({email,password})
    check(!outsideLogin.error && outsideLogin.data.session?.access_token,'Outside-domain JWT unavailable.')
    const outsider=outsideLogin.data.session.access_token
    await expectStatus(await app('/api/events',outsider,draft),401,'Outside-domain Node post')
    await denied(await direct(outsider),'Outside-domain direct post')
    const revoked=await json(await app('/api/auth/sign-out',session.accessToken,{}),200,'Verified poster sign-out')
    check(revoked.revoked===true,'Revocation not confirmed.')
    await expectStatus(await app('/api/events',session.accessToken,draft),401,'Revoked Node post')
    await denied(await direct(session.accessToken),'Revoked direct post')
    const rejected=await admin.from('events').select('id').eq('title',draft.title)
    check(!rejected.error && rejected.data?.length===0,'Rejected attempts created a row.')
    pass('Real outside-domain and revoked SCU JWTs cannot post through Node or direct database API')
  } finally { await context.close() }
}

try {
  await waitForServer()
  check((await json(await app('/api/auth/status'), 200, 'Auth status')).enabled === true, 'Auth feature disabled in isolated test.')
  browser = await chromium.launch({ headless: true })
  if (process.argv.includes('--verified-posting-only') || process.argv.includes('--diagnose-authenticated-retry')) {
    await verifyAuthenticatedPosting()
    console.log('Completed '+passed+' protected-posting acceptance checkpoints.')
  } else if (process.argv.includes('--diagnose-lost-post')) {
    await diagnoseLostPostResponse()
  } else {
    const expectQuiet = process.argv.includes('--expect-quiet')
    const liveEvent = await verifyDatabaseCatalog({ browser, base, admin, app, json, pass, runId, expectQuiet })
    if (!process.argv.includes('--catalog-only')) await runAccountChecks(liveEvent, process.argv.includes('--ui-only'), expectQuiet)
    console.log('Completed ' + passed + ' real-stack acceptance checkpoints.')
  }
} catch (error) {
  // Never print exception objects, response bodies, tokens, codes or traces.
  // Playwright failures may include sensitive field values in their messages.
  const message = error instanceof Error && error.message
    ? error.message.split('\n')[0].replace(/\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted JWT]')
    : 'Unknown integration error'
  console.error('FAIL: ' + message)
  process.exitCode = 1
} finally {
  if (browser) await browser.close()
  server.kill('SIGTERM')
}
