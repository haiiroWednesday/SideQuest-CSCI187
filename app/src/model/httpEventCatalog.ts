// Same-origin port. Database credentials and SDK calls stay in the Node server.
import { EventCatalogError, isCatalogEvent, isCatalogId, isEditKey, postingDraftErrors, firstFieldError, NOT_OWNED_ERROR, NOT_YOUR_EVENT_ERROR, type CampusEvent, type EventCatalogPort, type PostedEvent } from './eventCatalog'

export function createHttpEventCatalog(fetcher: typeof fetch = (...args) => fetch(...args), postingToken?: () => Promise<string | null>): EventCatalogPort {
  async function request(path: string, init?: RequestInit): Promise<unknown> {
    let response: Response
    try { response = await fetcher(path, { ...init, credentials: 'same-origin', signal: AbortSignal.timeout(25_000) }) }
    catch { throw new EventCatalogError('unavailable', init?.method === 'POST' ? 'Could not confirm this post. Check Discover before trying again.' : init?.method === 'PATCH' ? 'Could not save your changes. Check the event before trying again.' : init?.method === 'DELETE' ? 'Could not confirm the delete. Check Discover before trying again.' : 'Could not load events. Please try again.') }
    let data: unknown
    try { data = await response.json() } catch { throw new EventCatalogError('unavailable', 'The catalog returned an unreadable response. Please try again.') }
    if (!response.ok) {
      const error = typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string' ? data.error : 'The catalog is unavailable. Please try again.'
      throw new EventCatalogError(response.status === 400 || response.status === 403 ? 'invalid' : 'unavailable', error)
    }
    return data
  }
  function valid(data: unknown): CampusEvent {
    if (!isCatalogEvent(data)) throw new EventCatalogError('unavailable', 'The catalog returned invalid event details. Please try again.')
    return data
  }
  async function post(draft: Parameters<EventCatalogPort['create']>[0]): Promise<PostedEvent> {
    const error = firstFieldError(postingDraftErrors(draft))
    if (error) throw new EventCatalogError('invalid', error)
    const token = postingToken ? await postingToken() : null
    if (postingToken && !token) throw new EventCatalogError('invalid', 'Sign in with your SCU account to post an event.')
    const data = await request('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(token ? { redirect: 'error' as const } : {}), body: JSON.stringify(draft) })
    // The edit key is for this browser only; it is passed on separately and never kept in the event.
    const { editKey, ...event } = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
    const posted = valid(event)
    return isEditKey(editKey) ? { ...posted, editKey } : posted
  }
  /** The signed-in session for owner requests. Throws when the student is signed out. */
  async function ownerHeaders(action: string): Promise<Record<string, string>> {
    const token = postingToken ? await postingToken() : null
    if (!token) throw new EventCatalogError('invalid', `Sign in with your SCU account to ${action}.`)
    return { Authorization: `Bearer ${token}` }
  }
  const owner = postingToken ? {
    async updateOwn(id: string, draft: Parameters<EventCatalogPort['create']>[0]) {
      const error = firstFieldError(postingDraftErrors(draft))
      if (error) throw new EventCatalogError('invalid', error)
      if (!isCatalogId(id)) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
      const event = valid(await request(`/api/events?id=${encodeURIComponent(id)}`, {
        method: 'PATCH', redirect: 'error', headers: { 'Content-Type': 'application/json', ...await ownerHeaders('edit your event') }, body: JSON.stringify(draft),
      }))
      if (event.id !== id) throw new EventCatalogError('unavailable', 'The catalog returned the wrong event. Please try again.')
      return event
    },
    async deleteOwn(id: string) {
      if (!isCatalogId(id)) throw new EventCatalogError('invalid', NOT_OWNED_ERROR)
      const data = await request(`/api/events?id=${encodeURIComponent(id)}`, { method: 'DELETE', redirect: 'error', headers: await ownerHeaders('delete your event') })
      if (!data || typeof data !== 'object' || !('deleted' in data) || data.deleted !== id) {
        throw new EventCatalogError('unavailable', 'Could not confirm the delete. Check Discover before trying again.')
      }
    },
    async reportPost(id: string, reason: 'not_real' | 'wrong_details') {
      if (!isCatalogId(id)) throw new EventCatalogError('invalid', 'Only students’ posts can be reported.')
      const data = await request(`/api/events/report?id=${encodeURIComponent(id)}`, {
        method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', ...await ownerHeaders('report an event') }, body: JSON.stringify({ reason }),
      })
      if (!data || typeof data !== 'object' || !('reported' in data) || data.reported !== id) {
        throw new EventCatalogError('unavailable', 'Could not confirm your report. Try again.')
      }
    },
    async ownIds() {
      const data = await request('/api/events/mine', { redirect: 'error', headers: await ownerHeaders('see your events') })
      const ids = data && typeof data === 'object' && 'ids' in data && Array.isArray(data.ids) ? data.ids : null
      if (!ids) throw new EventCatalogError('unavailable', 'Could not load your events. Please try again.')
      return ids.filter((id): id is string => typeof id === 'string' && isCatalogId(id))
    },
  } : {}
  return {
    ...owner,
    async create(draft) {
      const { editKey: _key, ...event } = await post(draft)
      return event
    },
    createWithEditKey: post,
    async update(id, draft, editKey) {
      const error = firstFieldError(postingDraftErrors(draft))
      if (error) throw new EventCatalogError('invalid', error)
      if (!isCatalogId(id) || !isEditKey(editKey)) throw new EventCatalogError('invalid', NOT_YOUR_EVENT_ERROR)
      const event = valid(await request(`/api/events?id=${encodeURIComponent(id)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-SideQuest-Edit-Key': editKey }, body: JSON.stringify(draft),
      }))
      if (event.id !== id) throw new EventCatalogError('unavailable', 'The catalog returned the wrong event. Please try again.')
      return event
    },
    async listUpcoming() {
      const data = await request('/api/events')
      if (!Array.isArray(data)) throw new EventCatalogError('unavailable', 'The catalog returned an invalid event list. Please try again.')
      return data.map(valid)
    },
    async getById(id) {
      if (!isCatalogId(id)) return null
      const data = await request(`/api/events?id=${encodeURIComponent(id)}`)
      if (data === null) return null
      const event = valid(data)
      if (event.id !== id) throw new EventCatalogError('unavailable', 'The catalog returned the wrong event. Please try again.')
      return event
    },
  }
}
