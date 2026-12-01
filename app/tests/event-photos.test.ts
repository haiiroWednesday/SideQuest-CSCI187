import { afterEach, describe, expect, it, vi } from 'vitest'
import { eventPhoto, loadLivePhotos, registerEventPhotos, registerLivePhotos } from '../src/controller/eventPhotos'

afterEach(() => registerEventPhotos({}))

describe('event photos: only what was registered', () => {
  it('has no photo for any event until one is registered, so the app shows its drawn card', () => {
    expect(eventPhoto('Open Mic Night')).toBeNull()
    expect(eventPhoto('')).toBeNull()
  })
  it('returns the photo registered for exactly that title', () => {
    const guitar = { src: '/guitar.webp', alt: 'A guitar', shape: 'wide' as const }
    registerEventPhotos({ 'Open Mic Night': guitar })
    expect(eventPhoto('Open Mic Night')).toEqual(guitar)
    expect(eventPhoto('open mic night')).toBeNull()
    expect(eventPhoto('Open Mic')).toBeNull()
  })
  it('replaces the whole set on each registration', () => {
    registerEventPhotos({ A: { src: '/a.webp', alt: 'a', shape: 'square' } })
    registerEventPhotos({ B: { src: '/b.webp', alt: 'b', shape: 'flyer' } })
    expect(eventPhoto('A')).toBeNull()
    expect(eventPhoto('B')?.shape).toBe('flyer')
  })
})

describe('live photos from the SCU calendar', () => {
  const id = 'da2f880c-2a83-8d1a-8c04-000000000001'
  afterEach(() => registerLivePhotos({}))
  it('gives a listing its picture by id, served from our own origin, ahead of any title match', () => {
    registerEventPhotos({ Ofrenda: { src: '/sample.webp', alt: 'sample', shape: 'wide' } })
    registerLivePhotos({ [id.toUpperCase()]: 'Candles', 'not-an-id': 'x', [`${id.slice(0, -1)}2`]: 7 })
    expect(eventPhoto('Ofrenda', id)).toEqual({ src: `/api/events/photo/${id}`, alt: 'Candles', shape: 'square' })
    expect(eventPhoto('Ofrenda', `${id.slice(0, -1)}2`)).toMatchObject({ alt: '' })
    expect(eventPhoto('Ofrenda')).toMatchObject({ src: '/sample.webp' })
    expect(eventPhoto('Other', 'da2f880c-2a83-8d1a-8c04-000000000009')).toBeNull()
  })
  it('reads the list from the server and keeps the old photos when the read fails', async () => {
    const ok = vi.fn<typeof fetch>(async () => Response.json({ photos: { [id]: 'Candles' } }))
    await loadLivePhotos(ok)
    expect(ok.mock.calls[0][0]).toBe('/api/events/photos')
    expect(eventPhoto('x', id)?.alt).toBe('Candles')
    await loadLivePhotos(vi.fn<typeof fetch>(async () => { throw new Error('offline') }))
    await loadLivePhotos(vi.fn<typeof fetch>(async () => new Response('nope', { status: 503 })))
    expect(eventPhoto('x', id)?.alt).toBe('Candles')
  })
})
