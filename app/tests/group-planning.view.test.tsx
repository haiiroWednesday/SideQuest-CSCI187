// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { GroupPlanningView } from '../src/view/GroupPlanningView'
import type { GroupClientPort, GroupDetail } from '../src/controller/groupClient'

const orgId = '11111111-1111-4111-8111-111111111111'
const amy = '22222222-2222-4222-8222-222222222222'
const planId = '44444444-4444-4444-8444-444444444444'
const eventId = '55555555-5555-4555-8555-555555555555'
const basePlan: GroupDetail = {
  id: planId, eventId, organizerId: orgId, status: 'proposed', revision: 0,
  participants: [], invitations: [],
}
const events = [{
  id: eventId, title: 'Music workshop', hostName: 'SCU Music',
  description: 'Learn together', location: 'Music Hall', date: '2030-11-08',
  start: '14:00', end: '15:00',
}]
const routes = { discover: '#discover', groups: '#groups', schedule: '#schedule', post: '#post' }
afterEach(cleanup)

describe('authenticated group page: proposal, participant and recoverable errors', () => {
  it('creates a real event-based proposal and shows it in the same session', async () => {
    const client: GroupClientPort = {
      list: vi.fn(async () => []),
      create: vi.fn(async () => basePlan),
      get: vi.fn(async () => basePlan),
      act: vi.fn(async () => basePlan),
    }
    render(<GroupPlanningView actorId={orgId} client={client} events={events} routes={routes} />)
    const ownId = screen.getByRole<HTMLInputElement>('textbox', { name: 'Your account ID' })
    expect(ownId.value).toBe(orgId)
    expect(ownId.readOnly).toBe(true)
    await waitFor(() => expect(client.list).toHaveBeenCalledOnce())
    fireEvent.change(screen.getByLabelText('Choose a real campus event'), {
      target: { value: eventId },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create group proposal' }))
    await waitFor(() => expect(client.create).toHaveBeenCalledWith(eventId))
    await waitFor(() => expect(screen.getByText('Awaiting responses')).toBeTruthy())
    expect(screen.getByText('No participants invited yet.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirm group outing' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getAllByText('Music workshop').length).toBeGreaterThan(0)
  })

  it('lets the organizer review an existing group and refresh without altering a reply', async () => {
    const current = { ...basePlan, revision: 4, participants: [{ userId: amy, response: 'works' as const }] }
    const client: GroupClientPort = {
      list: vi.fn(async () => [basePlan]),
      create: vi.fn(async () => basePlan),
      get: vi.fn(async () => current),
      act: vi.fn(async () => current),
    }
    render(<GroupPlanningView actorId={orgId} client={client} events={events} routes={routes} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /Music workshop/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Music workshop/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm group outing' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Confirm group outing' }))
    await waitFor(() => expect(client.act).toHaveBeenCalledWith(planId, { action: 'confirm', expectedRevision: 4 }))
    fireEvent.click(screen.getByRole('button', { name: 'Refresh responses' }))
    await waitFor(() => expect(client.get).toHaveBeenCalledTimes(2))
  })

  it('shows a stale conflict explicitly and does not replay the action automatically', async () => {
    const plan = { ...basePlan, revision: 7, participants: [{ userId: amy, response: 'works' as const }] }
    const client: GroupClientPort = {
      list: vi.fn(async () => [plan]),
      create: vi.fn(async () => plan),
      get: vi.fn(async () => plan),
      act: vi.fn(async () => { throw Error('The plan changed. Refresh to see the latest responses.') }),
    }
    render(<GroupPlanningView actorId={orgId} client={client} events={events} routes={routes} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /Music workshop/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Music workshop/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm group outing' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Confirm group outing' }))
    await waitFor(() => expect(screen.getAllByRole('alert').some(
      node => node.textContent?.includes('The plan changed'),
    )).toBe(true))
    expect(client.act).toHaveBeenCalledTimes(1)
    // One error announcement, even when a selected panel is present.
    expect(screen.getAllByRole('alert')).toHaveLength(1)
  })


  it('keeps an unsaved group note when refreshing the same authorized plan', async () => {
    const plan: GroupDetail = {
      ...basePlan, participants: [{ userId: amy, response: 'if', ifCondition: 'Original' }],
    }
    let finishRefresh!: (plan: GroupDetail) => void
    const refresh = new Promise<GroupDetail>(resolve => { finishRefresh = resolve })
    const client: GroupClientPort = {
      list: vi.fn(async () => [plan]),
      create: vi.fn(async () => plan),
      get: vi.fn().mockResolvedValueOnce(plan).mockReturnValueOnce(refresh),
      act: vi.fn(async () => plan),
    }
    render(<GroupPlanningView actorId={amy} client={client} events={events} routes={routes} />)
    const pick = await screen.findByRole('button', { name: /Music workshop/ })
    await act(async () => { fireEvent.click(pick) })
    const note = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Your note for the group/ })
    const save = () => screen.getByRole('button', { name: 'Save note' })
    // A textarea can be mounted while its fieldset is disabled. Wait for the
    // loaded, editable form and its initial server value before simulating typing.
    await waitFor(() => {
      expect(note().matches(':disabled')).toBe(false)
      expect(note().value).toBe('Original')
    })
    fireEvent.change(note(), { target: { value: 'Draft before refresh' } })
    expect(note().value).toBe('Draft before refresh')
    expect(save().matches(':disabled')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh responses' }))
    expect(client.get).toHaveBeenCalledTimes(2)
    expect(note().matches(':disabled')).toBe(true)
    expect(note().value).toBe('Draft before refresh')
    await act(async () => { finishRefresh({ ...plan, revision: 1 }) })
    expect(note().matches(':disabled')).toBe(false)
    expect(note().value).toBe('Draft before refresh')
    expect(save().matches(':disabled')).toBe(false)
    fireEvent.click(save())
    await waitFor(() => expect(client.act).toHaveBeenCalledWith(plan.id, {
      action: 'respond', expectedRevision: 1, response: 'if', condition: 'Draft before refresh',
    }))
  })

  it('distinguishes a failed group-list request from a genuinely empty list and recovers on retry', async () => {
    const client: GroupClientPort = {
      list: vi.fn()
        .mockRejectedValueOnce(new Error('The group service could not be reached.'))
        .mockResolvedValueOnce([]),
      create: vi.fn(async () => basePlan),
      get: vi.fn(async () => basePlan),
      act: vi.fn(async () => basePlan),
    }
    render(<GroupPlanningView actorId={orgId} client={client} events={events} routes={routes} />)
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('could not be reached'))
    // An API failure must not be presented as an empty plan list or invite prompt.
    expect(screen.queryByText('No shared plans yet.')).toBeNull()
    expect(screen.queryByText('Select a plan above to review invitations and responses.')).toBeNull()
    expect(screen.getAllByRole('alert')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Refresh group list' }))
    await waitFor(() => expect(client.list).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByText('No shared plans yet.')).toBeTruthy())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('ignores a stale action result when the authenticated client changes', async () => {
    const awaiting = { ...basePlan, participants: [{ userId: amy, response: 'works' as const }] }
    const confirmed = { ...awaiting, status: 'confirmed' as const, revision: 1 }
    let resolveAction: ((plan: GroupDetail) => void) | undefined
    const oldClient: GroupClientPort = {
      list: vi.fn(async () => [awaiting]),
      create: vi.fn(async () => awaiting),
      get: vi.fn(async () => awaiting),
      act: vi.fn(() => new Promise<GroupDetail>(resolve => { resolveAction = resolve })),
    }
    const replacementClient: GroupClientPort = {
      list: vi.fn(async () => [awaiting]),
      create: vi.fn(async () => awaiting),
      get: vi.fn(async () => awaiting),
      act: vi.fn(async () => awaiting),
    }
    const { rerender } = render(<GroupPlanningView actorId={orgId}
      client={oldClient} events={events} routes={routes} />)
    await waitFor(() => expect(screen.getByRole('button', { name: /Music workshop/ })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Music workshop/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm group outing' })).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Confirm group outing' }))
    await waitFor(() => expect(oldClient.act).toHaveBeenCalledTimes(1))

    // A provider/session change invalidates all earlier asynchronous updates.
    rerender(<GroupPlanningView actorId={orgId}
      client={replacementClient} events={events} routes={routes} />)
    await waitFor(() => expect(replacementClient.list).toHaveBeenCalledTimes(1))
    expect(resolveAction).toBeDefined()
    resolveAction!(confirmed)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Confirm group outing' }) as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText('Confirmed')).toBeNull()
    expect(screen.getByText('Awaiting responses')).toBeTruthy()
  })
})
