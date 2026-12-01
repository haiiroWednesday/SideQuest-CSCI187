// VIEW: the Google Calendar step in the review build (Dec 1, Cyn: "make a Google Connect" for the demo).
// The review build has no server, so no Google account can be reached. This panel walks the same three
// steps as the real one (GooglePanel.tsx): what SideQuest sees, a permission step, then busy time in the
// week in Google blue. The permission step is SideQuest's own card, plainly labelled as a stand-in for
// Google's screen; nothing is sent anywhere and nothing is saved.
import { useState } from 'react'
import './google.css'

export type DemoGoogle = {
  /** Google's sample busy time is in the week. */
  connected: boolean
  /** How many sample busy times came from Google this week. */
  count: number
  connect: () => void
  disconnect: () => void
}

export function GoogleDemoPanel({ google }: { google: DemoGoogle }) {
  const [asking, setAsking] = useState(false)
  return (
    <section className="sq-google sq-google-demo" aria-labelledby="sq-google-demo-title">
      <h2 id="sq-google-demo-title">Google Calendar</h2>
      <p className="sq-google-demo-tag">Demo: sample busy time, no Google account used.</p>
      {google.connected ? (
        <>
          <p className="sq-google-note" role="status">Connected. {google.count} busy {google.count === 1 ? 'time' : 'times'} from Google this week, in blue.</p>
          <button type="button" className="sq-google-quiet" onClick={google.disconnect}>Disconnect</button>
        </>
      ) : asking ? (
        <div className="sq-google-ask" role="group" aria-label="Stand-in for Google's permission screen">
          <p className="sq-google-ask-label">Stand-in for Google's permission screen</p>
          <p className="sq-google-ask-q">Let SideQuest see when you're busy?</p>
          <p>Start and end times only. No titles, people or places.</p>
          <div className="sq-google-row">
            <button type="button" className="sq-google-go" onClick={google.connect}>Allow</button>
            <button type="button" className="sq-google-quiet" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <>
          <ul className="sq-google-shared" aria-label="What SideQuest sees">
            <li>When you're busy: start and end only. No titles, people or places.</li>
            <li>Disconnect removes Google's busy time from SideQuest.</li>
          </ul>
          <div className="sq-google-row">
            <button type="button" className="sq-google-go" onClick={() => setAsking(true)}>Connect Google</button>
          </div>
        </>
      )}
    </section>
  )
}
