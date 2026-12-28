import test from 'node:test'
import assert from 'node:assert/strict'
import { independentRoute } from './independentRoute.mjs'
const approved = { approved: true }
const dance = { id: 'scu-presents-dance', adapter: 'vivenu-page' }
const google = { id: 'scu-acm-calendar', adapter: 'google-public-calendar' }

test('SCU Presents routes to its existing reader without a synthetic export URL', () => {
  assert.equal(independentRoute(dance, approved), 'fixed-reader')
  assert.equal(independentRoute(dance, { approved: false }), null)
  assert.equal(independentRoute(dance, { ...approved, transport: 'public-ics' }), null)
  assert.equal(independentRoute({ ...dance, adapter: 'unrecognized' }, { ...approved, url: 'https://example.invalid/' }), null)
})

test('Google transports remain explicit and only calendar sources can select ICS', () => {
  assert.equal(independentRoute(google, approved), 'google-api')
  assert.equal(independentRoute(google, { ...approved, transport: 'public-ics' }), 'public-ics')
  assert.equal(independentRoute(google, { ...approved, transport: 'unknown' }), null)
  assert.equal(independentRoute(dance, { ...approved, transport: null }), null)
})

test('retired and central identities remain excluded regardless of configuration', () => {
  for (const id of ['qlusion', 'scu-livewhale']) {
    assert.equal(independentRoute({ id, adapter: 'google-public-calendar' }, approved), null)
    assert.equal(independentRoute({ id }, { ...approved, url: 'https://example.invalid/' }), null)
  }
  for (const value of [null, true, [], {}, { approved: 'true' }]) assert.equal(independentRoute(dance, value), null)
  assert.equal(independentRoute(null, approved), null)
})

test('a registered organizer export keeps the existing explicit opt-in contract', () => {
  const source = { id: 'scu-organization', adapter: null }
  assert.equal(independentRoute(source, approved), null)
  assert.equal(independentRoute(source, { ...approved, url: 'https://example.invalid/' }), 'organizer-export')
})

test('theatre and music are separately approved fixed readers', () => {
  const source = { id: 'scu-presents-theatre-music', adapter: 'vivenu-page' }
  assert.equal(independentRoute(source, approved), 'fixed-reader')
  assert.equal(independentRoute(source, { approved: false }), null)
  assert.equal(independentRoute(source, { ...approved, transport: 'public-ics' }), null)
})
