// VIEW: Google Calendar without an account (Dec 1, Cyn: "Google Calendar should be separate from signing in").
// A one-time read: Google's own consent in a new tab, then this tab brings the week's busy time in.
// The server reads start and end only, revokes Google's token at once, and keeps nothing.
import { useEffect, useState } from 'react'
import type { BusyBlock, GoogleClient } from '../controller/googleClient'
import './google.css'

type Props = {
  client: GoogleClient
  /** The days shown on the day bar, YYYY-MM-DD, at most two weeks. */
  week: { from: string; to: string }
  /** Lays the blocks in the week, in Google blue. Returns how many landed. */
  onImported: (blocks: BusyBlock[]) => number
}

export function GoogleReadPanel({ client, week, onImported }: Props) {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [consent, setConsent] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    void client.status().then(s => { if (live) setEnabled(s.calendar.enabled) })
    return () => { live = false }
  }, [client])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    try { await task() }
    catch (error) { setNote(error instanceof Error ? error.message : 'Google is unavailable right now.') }
    finally { setBusy(false) }
  }
  const start = () => run(async () => { setConsent(await client.guestReadUrl(week.from, week.to)); setNote(null) })
  const bringIn = () => run(async () => {
    const blocks = await client.guestPickup()
    const landed = onImported(blocks)
    setConsent(null)
    setNote(blocks.length ? `Brought in ${landed} busy ${landed === 1 ? 'time' : 'times'} from Google, in blue.` : 'No busy time in Google this week.')
  })

  if (!enabled) return null
  return (
    <section className="sq-google" aria-labelledby="sq-google-read-title">
      <h2 id="sq-google-read-title">Google Calendar</h2>
      {note && <p className="sq-google-note" role="status">{note}</p>}
      {!consent ? (
        <>
          <ul className="sq-google-shared" aria-label="What SideQuest sees">
            <li>When you're busy this week: start and end only. No titles, people or places.</li>
            <li>One read, no account needed. SideQuest lets go of Google right after and saves nothing.</li>
          </ul>
          <div className="sq-google-row">
            <button type="button" className="sq-google-go" disabled={busy} onClick={start}>Connect Google</button>
          </div>
        </>
      ) : (
        <div className="sq-google-row" role="group" aria-label="Google authorization">
          <p>Allow access in the Google tab, then come back here.</p>
          <a className="sq-google-go sq-google-consent" href={consent} target="_blank" rel="noopener noreferrer">Continue to Google (new tab)</a>
          <button type="button" className="sq-google-go" disabled={busy} onClick={bringIn}>Bring it in</button>
          <button type="button" className="sq-google-quiet" disabled={busy} onClick={() => setConsent(null)}>Cancel</button>
        </div>
      )}
    </section>
  )
}
