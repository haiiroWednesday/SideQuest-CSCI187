// VIEW: Google Calendar without an account (Dec 1, Cyn: "Google Calendar should be separate from signing in").
// Dec 2: one tab and one button. The old panel sent Google to a second tab and waited for "Bring it in" here,
// which people missed. Now the button leaves for Google's own consent in this tab, and SideQuest brings the
// week in when Google sends you back (App). The server reads start and end only and keeps nothing.
import { useEffect, useState } from 'react'
import type { GoogleClient } from '../controller/googleClient'
import { GoogleSetupButton } from './SetupOnce'
import './google.css'
import './setup-once.css'

type Props = {
  client: GoogleClient
  /** Leaves for Google's consent screen in this tab. Rejects when Google can't be reached. */
  onStart: () => Promise<void>
}

export function GoogleReadPanel({ client, onStart }: Props) {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let live = true
    void client.status().then(s => { if (live) setEnabled(s.calendar.enabled) })
    return () => { live = false }
  }, [client])

  async function start() {
    setLeaving(true); setNote(null)
    try { await onStart() }
    catch (error) { setNote(error instanceof Error ? error.message : 'Google is unavailable right now.'); setLeaving(false) }
  }

  if (!enabled) return null
  return (
    <section className="sq-google sq-google-read" aria-labelledby="sq-google-read-title">
      <h2 id="sq-google-read-title">Your week from Google Calendar</h2>
      {/* The same promise as the welcome sheet, in Google blue: a class keeps its time and loses its name. */}
      <div className="sq-setup-kept" aria-hidden="true">
        <span className="sq-setup-said"><s>CSEN 20 lab</s> 3:15 to 5</span>
        <span className="sq-setup-arrow">→</span>
        <span className="sq-setup-block sq-google-block">Busy 3:15–5pm</span>
      </div>
      <p className="sq-google-plain">SideQuest reads when you’re busy this week and nothing else. Your events stay in Google.</p>
      {note && <p className="sq-google-note" role="status">{note}</p>}
      <GoogleSetupButton onConnect={() => void start()} disabled={leaving} />
      <p className="sq-google-after">{leaving ? 'Opening Google…' : 'Google asks you to allow it, then brings you right back here.'}</p>
    </section>
  )
}
