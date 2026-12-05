import { useEffect, useRef } from 'react'
import './setup-once.css'

/**
 * Setup: shown whenever the week has no busy time and no Google Calendar, signed in or not (Dec 5). One question,
 * big answers. "Not now" puts it off for this tab (controller/setupOnce.ts). Busy time is changed in My Schedule.
 */
export function SetupOnce({ onAddBusy, onSkip, google = null }: {
  onAddBusy: () => void
  onSkip: () => void
  /** The Google connect control, when the server offers it. */
  google?: React.ReactNode
}) {
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = sheet.current!
    el.querySelector<HTMLElement>('button, a[href]')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onSkip(); return }
      if (e.key !== 'Tab') return
      const stops = [...el.querySelectorAll<HTMLElement>('button, a[href], input')].filter(x => !x.hasAttribute('disabled'))
      const first = stops[0], last = stops[stops.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onSkip])
  return (
    <div className="sq-discover-page sq-oi-host">
      <div className="sq-oi-scrim">
        <div className="sq-oi-sheet sq-setup" role="dialog" aria-modal="true" aria-labelledby="sq-setup-title" ref={sheet}>
          <h2 id="sq-setup-title">When are you busy?</h2>
          <p className="sq-setup-why">SideQuest shows what fits around it.</p>
          {/* The promise, shown being kept: what you say loses its reason and stays as a time. */}
          <div className="sq-setup-kept" aria-hidden="true">
            <span className="sq-setup-said"><s>Chem lab</s> 2 to 4</span>
            <span className="sq-setup-arrow">→</span>
            <span className="sq-setup-block">Busy 2–4pm</span>
          </div>
          <ul className="sq-setup-promises">
            <li>SideQuest saves the times only, not what you’re doing.</li>
            {google && <li>Google Calendar access is read-only. SideQuest can’t add or change events.</li>}
          </ul>
          <div className="sq-setup-answers">
            {google}
            <button type="button" className="sq-primary sq-setup-add" onClick={onAddBusy}>Add busy time</button>
            <button type="button" className="sq-text-button sq-setup-skip" onClick={onSkip}>Not now</button>
          </div>
          <p className="sq-setup-later">Change it any time in My Schedule.</p>
        </div>
      </div>
    </div>
  )
}

/** C5 + C6 (Nov 30): a hand-drawn page of day dots, one gold, with a small clock on its corner. Original, not Google's icon. */
export function GoogleCalIcon() {
  return (
    <svg className="sq-setup-cal" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.8 6.3c4.6-.4 9.2-.3 13.8.2.1 2.2.1 4.3 0 6.3" /><path d="M4.8 6.3c-.3 4.4-.2 8.8.2 13 2.3.2 4.6.3 6.9.2" />
      <path d="M8.2 4v4M14.8 4v4" /><path d="M5.2 10.1c4.3-.3 8.6-.2 12.9.1" />
      <path d="M8.2 13.3h.1M8.2 16.6h.1" /><circle className="sq-cal-gold" cx="11" cy="13.3" r="1.25" />
      <circle cx="16.6" cy="16.6" r="4.1" /><path className="sq-cal-hand" d="M16.6 14.4v2.4l1.6 1" />
    </svg>
  )
}

/** The Google Calendar answer in setup, in Google's own blue (the colour its busy time has in the week). */
export function GoogleSetupButton({ onConnect, disabled = false }: { onConnect: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="sq-setup-google" onClick={onConnect} disabled={disabled}>
      <GoogleCalIcon />
      Connect Google Calendar
    </button>
  )
}
