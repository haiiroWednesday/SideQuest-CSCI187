// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PICTURE, FIGURE_IDS, PHOTO_LIMIT, PICTURE_KEY, onPicture, readPicture, savePicture } from '../src/controller/profilePicture'
import { onSignedInEmail, setSignedInEmail, signedInEmail } from '../src/controller/accountName'

const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ'

describe('profile picture on this device', () => {
  beforeEach(() => localStorage.clear())

  it('starts as the gold hummingbird and offers twelve figures', () => {
    expect(readPicture()).toEqual({ figure: 'hum-gold' })
    expect(DEFAULT_PICTURE).toEqual({ figure: 'hum-gold' })
    expect(FIGURE_IDS).toHaveLength(12)
    expect(FIGURE_IDS.filter(id => id.startsWith('hum-'))).toEqual(['hum-gold', 'hum-rose', 'hum-green', 'hum-lilac'])
    expect(FIGURE_IDS.some(id => id.startsWith('kid-'))).toBe(false)
  })

  it('keeps a chosen figure and tells whoever is listening', () => {
    const tell = vi.fn()
    const stop = onPicture(tell)
    expect(savePicture({ figure: 'cloud' })).toBe(true)
    expect(readPicture()).toEqual({ figure: 'cloud' })
    expect(tell).toHaveBeenCalledTimes(1)
    stop()
    savePicture({ figure: 'star' })
    expect(tell).toHaveBeenCalledTimes(1)
  })

  it('keeps a small photo, and a figure chosen later replaces it', () => {
    expect(savePicture({ photo: PHOTO })).toBe(true)
    expect(readPicture()).toEqual({ photo: PHOTO })
    savePicture({ figure: 'ticket' })
    expect(readPicture()).toEqual({ figure: 'ticket' })
  })

  it('refuses a photo that is too large, not an image, or a link to somewhere else', () => {
    savePicture({ figure: 'flower' })
    for (const photo of [PHOTO + 'A'.repeat(PHOTO_LIMIT), 'data:text/html;base64,PHNjcmlwdD4=', 'https://example.edu/me.jpg', '']) {
      expect(savePicture({ photo })).toBe(false)
    }
    expect(readPicture()).toEqual({ figure: 'flower' })
  })

  it('refuses a figure that does not exist and falls back on unreadable storage', () => {
    expect(savePicture({ figure: 'bronco' as never })).toBe(false)
    for (const raw of ['not json', '{"figure":"bronco"}', '{"photo":"javascript:alert(1)"}', '[]', 'null']) {
      localStorage.setItem(PICTURE_KEY, raw)
      expect(readPicture()).toEqual({ figure: 'hum-gold' })
    }
  })
})

describe('the email shown in the account panel', () => {
  it('is held in memory, tidied, and cleared on sign out', () => {
    const tell = vi.fn()
    const stop = onSignedInEmail(tell)
    expect(signedInEmail()).toBeNull()
    setSignedInEmail('  CJiao@scu.edu ')
    expect(signedInEmail()).toBe('cjiao@scu.edu')
    setSignedInEmail('cjiao@scu.edu')
    expect(tell).toHaveBeenCalledTimes(1)
    setSignedInEmail(null)
    expect(signedInEmail()).toBeNull()
    expect(tell).toHaveBeenCalledTimes(2)
    expect(JSON.stringify({ ...localStorage })).not.toContain('scu.edu')
    stop()
  })
})
