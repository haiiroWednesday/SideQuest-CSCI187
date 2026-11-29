// CONTROLLER: the profile picture this device shows for you. One of Cyn's four hummingbirds, one of the shape
// creatures (flat shapes with faces, from the round-6 boards), or a small
// photo you chose. Kept on the device: accounts have nowhere to store a picture yet.
export const PICTURE_KEY = 'sidequest.profile-picture.v1'
export const FIGURE_IDS = [
  'hum-gold', 'hum-rose', 'hum-green', 'hum-lilac',
  'sun', 'blob', 'cloud', 'flower', 'peak', 'burst',
  'star', 'ticket',
] as const
export type FigureId = typeof FIGURE_IDS[number]
export type ProfilePicture = { figure: FigureId } | { photo: string }
export const DEFAULT_PICTURE: ProfilePicture = { figure: 'hum-gold' }
/** A chosen photo is stored as a small JPEG. Anything larger than this is refused, so storage never fills up. */
export const PHOTO_LIMIT = 120_000

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
function store(): Store | null { try { return typeof localStorage === 'undefined' ? null : localStorage } catch { return null } }
const isFigure = (v: unknown): v is FigureId => typeof v === 'string' && (FIGURE_IDS as readonly string[]).includes(v)
const isPhoto = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= PHOTO_LIMIT

export function readPicture(storage: Store | null = store()): ProfilePicture {
  try {
    const v: unknown = JSON.parse(storage?.getItem(PICTURE_KEY) ?? 'null')
    if (v && typeof v === 'object') {
      if ('photo' in v && isPhoto(v.photo)) return { photo: v.photo }
      if ('figure' in v && isFigure(v.figure)) return { figure: v.figure }
    }
  } catch { /* fall through to the default */ }
  return DEFAULT_PICTURE
}

const listeners = new Set<() => void>()
/** Saves the picture. A photo that is not a small image is refused and nothing changes. */
export function savePicture(picture: ProfilePicture, storage: Store | null = store()): boolean {
  if ('photo' in picture ? !isPhoto(picture.photo) : !isFigure(picture.figure)) return false
  try { storage?.setItem(PICTURE_KEY, JSON.stringify(picture)) } catch { return false }
  listeners.forEach(tell => tell())
  return true
}
export function onPicture(tell: () => void): () => void { listeners.add(tell); return () => { listeners.delete(tell) } }
