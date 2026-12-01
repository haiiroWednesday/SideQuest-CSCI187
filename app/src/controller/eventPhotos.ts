// CONTROLLER: a host's photo for an event, when there is one.
// Live: SCU calendar listings carry their host's picture, served through our own server
// (server/eventPhotos.ts). Posted and club events have none and show their "Greetings from" card.
// The review build registers sample photos by title to try the look.
/** shape: the stamp that suits the photo (a tall photo is a flyer, a wide one is wide). */
export type EventPhoto = { src: string; alt: string; shape: 'wide' | 'square' | 'flyer' }

export const EVENT_PHOTOS_PATH = '/api/events/photos'
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_LIVE_PHOTOS = 2000

const byTitle = new Map<string, EventPhoto>()
let byId = new Map<string, EventPhoto>()
let version = 0
const listeners = new Set<() => void>()
const changed = () => { version++; for (const listener of listeners) listener() }

/** Replace the registered photos. Keys are event titles, which is all the review build's sample week shares. */
export function registerEventPhotos(photos: Readonly<Record<string, EventPhoto>>): void {
  byTitle.clear()
  for (const [title, photo] of Object.entries(photos)) byTitle.set(title, photo)
  changed()
}

/** Replace the live photos: event id → the host's alt text ('' when they gave none). */
export function registerLivePhotos(altById: Readonly<Record<string, unknown>>): void {
  const next = new Map<string, EventPhoto>()
  for (const [id, alt] of Object.entries(altById).slice(0, MAX_LIVE_PHOTOS)) {
    if (!ID.test(id)) continue
    const key = id.toLowerCase()
    next.set(key, { src: `/api/events/photo/${key}`, alt: typeof alt === 'string' ? alt.slice(0, 200) : '', shape: 'square' })
  }
  const same = next.size === byId.size && [...next].every(([id, photo]) => byId.get(id)?.alt === photo.alt)
  byId = next
  if (!same) changed()
}

/** Read which live events have a picture. A failed read keeps the photos already shown. */
export async function loadLivePhotos(fetcher: typeof fetch = fetch): Promise<void> {
  try {
    const response = await fetcher(EVENT_PHOTOS_PATH, { redirect: 'error', headers: { Accept: 'application/json' } })
    if (!response.ok) return
    const body: unknown = await response.json()
    const photos = body && typeof body === 'object' ? (body as { photos?: unknown }).photos : undefined
    if (photos && typeof photos === 'object' && !Array.isArray(photos)) registerLivePhotos(photos as Record<string, unknown>)
  } catch { /* Pictures are extra: the Greetings card stays. */ }
}

export function eventPhoto(title: string, id?: string): EventPhoto | null {
  const live = id ? byId.get(id.toLowerCase()) : undefined
  return live ?? byTitle.get(title) ?? null
}

export function subscribeEventPhotos(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function eventPhotosVersion(): number { return version }
