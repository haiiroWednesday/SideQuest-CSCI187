// @vitest-environment jsdom
// The retired posting policy must not introduce hidden fields or block a normal post.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PostEventForm } from '../src/view/PostEventForm'
import { createEventCatalog, type EventRow } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'

const now = () => new Date('2030-11-07T09:00:00-08:00')
const form = () => within(document.querySelector<HTMLFormElement>('.event-form')!)
function renderForm() {
  const rows = new Map<string, EventRow>()
  render(<PostEventForm connection={{ catalog: createEventCatalog(createInMemoryEventTable(rows), now), shared: true }} now={now} />)
  return rows
}
function fillBase() {
  const f = form()
  for (const [label, value] of Object.entries({ 'EVENT NAME': 'Photo Walk', 'HOST NAME': 'Art Club', DESCRIPTION: 'Bring a camera.', LOCATION: 'Library' })) {
    fireEvent.change(f.getByLabelText(label), { target: { value } })
  }
  fireEvent.change(f.getByLabelText('DATE'), { target: { value: '2030-11-14' } })
  fireEvent.change(f.getByLabelText('START'), { target: { value: '14:30' } })
  fireEvent.change(f.getByLabelText('END'), { target: { value: '15:30' } })
}
afterEach(() => cleanup())

describe('Post form without the retired posting rule', () => {
  it('asks for no organizer, contact, statement or space check', () => {
    renderForm()
    expect(screen.queryByLabelText('ORGANIZER')).toBeNull()
    expect(screen.queryByLabelText('CONTACT')).toBeNull()
    expect(screen.queryByLabelText('Room or space is confirmed')).toBeNull()
    expect(screen.queryByTestId('access-statement')).toBeNull()
  })
  it('submits a normal post without hidden policy fields', async () => {
    const rows = renderForm()
    fillBase()
    await userEvent.click(form().getByRole('button', { name: /post event/i }))
    await waitFor(() => expect(rows.size).toBe(1))
    const [row] = [...rows.values()]
    for (const key of ['organizer', 'contact', 'accessibility', 'host_kind', 'spaceConfirmed']) expect(row).not.toHaveProperty(key)
  })
})
