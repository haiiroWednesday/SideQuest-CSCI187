// VIEW: the event's picture at its true shape. Small as a stamp in lists, big on an opened card.
// Tapping the big one shows it full screen; Escape or a tap closes it.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Greetings, PhotoOrGreetings, stampFormatFor } from './Greetings'
import { eventPhoto } from '../controller/eventPhotos'
import { useEventPhotos } from './useEventPhotos'

/** `plate`: the opened card's top. The picture is drawn in its full wide shape across the card instead of
 *  as a stamp. */
export function EventPicture({ id, title, location, plate = false }: { id?: string; title: string; location: string; plate?: boolean }) {
  const [full, setFull] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const original = useRef<HTMLAnchorElement>(null)
  useEventPhotos()
  const photo = eventPhoto(title, id)
  const format = photo?.shape ?? stampFormatFor(title)
  // A host's photo shows plain; without one the event gets its "Greetings from" card.
  const picture = (shape?: typeof format) => photo
    ? <PhotoOrGreetings src={photo.src} alt={photo.alt || `Picture for ${title}`} location={location} format={shape} sky={plate && !shape} />
    : <Greetings location={location} format={shape} sky={plate && !shape} />
  useEffect(() => {
    if (!full) return
    close.current?.focus()
    // Capture first so Escape closes only the picture, and the details sheet under it stays open.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); setFull(false) }
      else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === close.current && original.current ? original.current : close.current)?.focus() } }
    window.addEventListener('keydown', onKey, true)
    return () => { window.removeEventListener('keydown', onKey, true); opener.current?.focus() }
  }, [full])
  return (
    <>
      <button ref={opener} type="button" className={`sq-pic sq-pic-${plate ? 'plate' : format}`} onClick={() => setFull(true)}>
        {/* The name comes from the stamp's own words plus a hidden hint, so what you see matches what is read out. */}
        <span className="sq-pic-paper">{picture(plate ? undefined : format)}</span>
        <span className="sq-visually-hidden">, show full screen</span>
      </button>
      {/* Rendered at the top of the page: a card's tilt and flip transforms would otherwise box it in. */}
      {full && createPortal(
        <div className="sq-pic-full" role="dialog" aria-modal="true" aria-label={`Picture for ${title}`} onClick={() => setFull(false)}>
          <span className={`sq-pic-paper sq-pic-${format}`}>{picture(format)}</span>
          <div className="sq-pic-actions" onClick={e => e.stopPropagation()}>
            {photo?.sourceUrl && <a ref={original} href={photo.sourceUrl} target="_blank" rel="noopener noreferrer">Original flyer post</a>}
            <button ref={close} type="button" className="sq-pic-close" onClick={() => setFull(false)}>Close</button>
          </div>
        </div>, document.body,
      )}
    </>
  )
}
