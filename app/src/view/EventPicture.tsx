// VIEW: the event's picture at its true shape. Small as a stamp in lists, big on an opened card.
// Tapping the big one shows it full screen; Escape or a tap closes it.
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Greetings, PhotoOrGreetings, stampFormatFor } from './Greetings'
import { eventPhoto } from '../controller/eventPhotos'
import { useEventPhotos } from './useEventPhotos'

/** `plate`: the opened card's top. The picture is drawn in its full wide shape across the card instead of
 *  as a stamp. */
export function EventPicture({ id, title, location, plate = false }: { id?: string; title: string; location: string; plate?: boolean }) {
  const [full, setFull] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const viewer = useRef<HTMLDialogElement>(null)
  useEventPhotos()
  const photo = eventPhoto(title, id)
  const format = photo?.shape ?? stampFormatFor(title)
  // A host's photo shows plain; without one the event gets its "Greetings from" card.
  const picture = (shape?: typeof format) => photo
    ? <PhotoOrGreetings src={photo.src} alt={photo.alt || `Picture for ${title}`} location={location} format={shape} sky={plate && !shape} />
    : <Greetings location={location} format={shape} sky={plate && !shape} />
  useLayoutEffect(() => {
    const dialog = viewer.current
    if (!full || !dialog) return
    // Keep the plan and remove buttons behind the photo out of the tab order.
    dialog.showModal()
    const button = trigger.current
    return () => {
      dialog.close()
      button?.focus({ preventScroll: true })
    }
  }, [full])
  return (
    <>
      <button ref={trigger} type="button" className={`sq-pic sq-pic-${plate ? 'plate' : format}`} onClick={() => setFull(true)}>
        {/* The name comes from the stamp's own words plus a hidden hint, so what you see matches what is read out. */}
        <span className="sq-pic-paper">{picture(plate ? undefined : format)}</span>
        <span className="sq-visually-hidden">, show full screen</span>
      </button>
      {/* Rendered at the top of the page: a card's tilt and flip transforms would otherwise box it in. */}
      {full && createPortal(
        <dialog ref={viewer} className="sq-pic-full" aria-label={`Picture for ${title}`}
          onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}
          onCancel={() => setFull(false)} onClick={() => setFull(false)}>
          <span className={`sq-pic-paper sq-pic-${format}`}>{picture(format)}</span>
          <button type="button" className="sq-pic-close" onClick={() => setFull(false)}>Close</button>
        </dialog>, document.body,
      )}
    </>
  )
}
