import test from 'node:test'
import assert from 'node:assert/strict'
import { approvedPublicationSource, PUBLICATION_APPROVAL } from './publicationPolicy.mjs'

const provider = 'fixture-campus'
const approved = { id: provider, page: 'https://example.invalid/club', access: PUBLICATION_APPROVAL }
const check = (entries, id = provider) => approvedPublicationSource({ sources: entries }, id)

test('only explicit approval provides the registered origin', () => {
  assert.deepEqual(check([approved]), { sourceOrigin: 'https://example.invalid' })
  assert.throws(() => check([{ ...approved, access: 'verified-public-review-only' }]), /review only/)
  for (const access of [undefined, null, '', 'research-only', 'public-ics-verified-live',
    'official-public-link-verified-api-access-pending', 'public-index-and-live-adapter-read-verified-candidate',
    'public-ics-verified-candidate', 'public-ics-http-404-organizer-export-needed',
    'organizer-partnership-needed', true, PUBLICATION_APPROVAL.toUpperCase()]) {
    assert.throws(() => check([{ ...approved, access }]), /not approved/)
  }
})

test('missing, duplicated or malformed identities cannot authorize publication', () => {
  assert.throws(() => check([]), /Unregistered/)
  assert.throws(() => check([approved, approved]), /ambiguous/)
  assert.throws(() => check([approved, { ...approved, access: 'research-only' }]), /ambiguous/)
  for (const id of [undefined, null, [provider], 'FIXTURE-CAMPUS', 'fixture campus']) {
    assert.throws(() => approvedPublicationSource({ sources: [approved] }, id), /Unregistered/)
  }
  for (const registry of [null, {}, { sources: {} }]) {
    assert.throws(() => approvedPublicationSource(registry, provider), /Unregistered/)
  }
})

test('reserved source ownership and invalid registry URLs remain blocked', () => {
  for (const id of ['scu-livewhale', 'qlusion']) {
    assert.throws(() => check([{ ...approved, id }], id), /ownership review/)
  }
  for (const page of [null, 'http://example.invalid', 'https://user:pass@example.invalid',
    'https://events.scu.edu/event/1', 'https://www.qlusion.com/events/1',
    'https://example.invalid./club', 'not a URL']) {
    assert.throws(() => check([{ ...approved, page }]), /Invalid registered source page/)
  }
})
