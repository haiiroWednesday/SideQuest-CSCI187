// VIEW: the signed-in Google Calendar panel. Connect, bring busy time in, choose whether plans go out, disconnect.
// It never shows or stores a Google token; the server keeps those.
// Dec 3, Cyn: the old panel was boxed buttons and three steps ("Connect Google", then "Continue to Google
// (new tab)", then "Check Google connection"). Now it looks like the guest panel and the welcome sheet: one
// Google-blue button that opens Google's consent in a new tab (a reload would sign you out, since the session
// lives in this tab only). When you come back, the panel checks with the server by itself and brings this
// week's busy time straight in.
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type BusyBlock, type GoogleClient, type GoogleStatus,
} from '../controller/googleClient'
import { GoogleCalIcon } from './SetupOnce'
import './google.css'
import './setup-once.css'

type Props = {
  client: GoogleClient
  /** The days shown on the day bar, YYYY-MM-DD, at most two weeks. */
  week: { from: string; to: string }
  importOnly?: boolean
  /** Persisted imported rows can outlive a lost connection or failed cleanup. */
  hasImportedBusy?: boolean
  onDisconnected?: () => void
  onImported?: (blocks: BusyBlock[]) => void
}

/** A consent started in another tab. `write` asks for plan export too; `opened` is false until the link is used. */
type ConsentAttempt = { url: string; write: boolean; opened: boolean }

/** How often, and for how long, the panel asks the server whether consent finished while you are away. */
const POLL_MS = 3000
const POLL_FOR_MS = 5 * 60 * 1000

export function GooglePanel({ client, week, onImported, onDisconnected, importOnly = false, hasImportedBusy = false }: Props) {
  const [status, setStatus] = useState<GoogleStatus | null>(null)
  const [withPlans, setWithPlans] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [attempt, setAttempt] = useState<ConsentAttempt | null>(null)
  // The consent address, fetched ahead so the blue button is a real link: a new tab opened after a wait
  // would be stopped by the browser's popup blocker.
  const [consent, setConsent] = useState<{ url: string; write: boolean } | null>(null)
  const [consentError, setConsentError] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [busy, setBusy] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const weekRef = useRef(week)
  weekRef.current = week

  useEffect(() => {
    let live = true
    setChecking(true)
    setStatus(null)
    setAttempt(null)
    setNote(null)
    client.status(true).then(s => { if (live) setStatus(s) }, error => {
      if (live) setNote(error instanceof Error ? error.message : 'Could not check your Google connection.')
    }).finally(() => { if (live) setChecking(false) })
    return () => { live = false }
  }, [client])

  const cal = status?.calendar
  const needsConsent = Boolean(cal?.enabled && !cal.connected)
  useEffect(() => {
    if (!needsConsent || attempt) return
    let live = true
    setConsent(null)
    setConsentError(null)
    client.connectUrl(withPlans).then(url => { if (live) setConsent({ url, write: withPlans }) }, error => {
      if (live) setConsentError(error instanceof Error ? error.message : 'Google is unavailable right now.')
    })
    return () => { live = false }
  }, [client, needsConsent, withPlans, attempt])

  async function run(task: () => Promise<void>) {
    setBusy(true)
    try { await task() }
    catch (error) { setNote(error instanceof Error ? error.message : 'Google is unavailable right now.') }
    finally { setBusy(false) }
  }

  const bringIn = useCallback(async () => {
    const blocks = await client.importBusy(weekRef.current.from, weekRef.current.to)
    await onImported?.(blocks)
    setNote(blocks.length ? `Brought in ${blocks.length} busy ${blocks.length === 1 ? 'time' : 'times'}.` : 'No busy time in Google this week.')
  }, [client, onImported])

  // Never trust the callback hash or a message from another tab. Only the server's account-scoped status can
  // enable Calendar actions. `quiet` is the automatic check: it says nothing until consent is confirmed.
  const checkConnection = useCallback(async (quiet = false) => {
    const next = await client.status(true)
    setStatus(next)
    if (!attempt) { setNote(next.calendar.connected ? 'Google Calendar is connected.' : null); return }
    if (next.calendar.connected && (!attempt.write || next.calendar.exportEnabled)) {
      setAttempt(null)
      setNote('Google Calendar is connected.')
      await bringIn()
    } else if (!quiet) setNote('Google hasn’t confirmed yet. Allow access in the Google tab, then come back.')
  }, [attempt, bringIn, client])

  // While a consent is open in another tab: check when this tab comes back into view, and every few seconds.
  useEffect(() => {
    if (!attempt?.opened) return
    let stopped = false
    const started = Date.now()
    const check = () => { if (!stopped && !document.hidden) void checkConnection(true).catch(() => {}) }
    const timer = window.setInterval(() => {
      if (Date.now() - started > POLL_FOR_MS) { window.clearInterval(timer); return }
      check()
    }, POLL_MS)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [attempt?.opened, checkConnection])

  const kept = (
    // The same promise as the welcome sheet, in Google blue: a class keeps its time and loses its name.
    <div className="sq-setup-kept" aria-hidden="true">
      <span className="sq-setup-said"><s>CSEN 20 lab</s> 3:15 to 5</span>
      <span className="sq-setup-arrow">→</span>
      <span className="sq-setup-block sq-google-block">Busy 3:15–5pm</span>
    </div>
  )

  if (!status || !cal) return (
    <section className="sq-google sq-google-read" aria-busy={checking || busy} aria-labelledby="sq-google-title">
      <h2 id="sq-google-title">Google Calendar</h2>
      {checking && <p className="sq-google-after">Checking Google…</p>}
      {note && <p className="sq-google-note" role="status">{note}</p>}
      {!checking && <button type="button" className="sq-text-button" disabled={busy}
        onClick={() => run(() => checkConnection())}>Try again</button>}
    </section>
  )

  const disconnect = () => run(async () => {
    const result = await client.disconnect()
    setConfirmLeave(false)
    setStatus({ ...status, calendar: { ...cal, connected: false, exportEnabled: false } })
    onDisconnected?.()
    setNote(result.revocationConfirmed === true ? 'Google is disconnected.' : 'Google is disconnected from SideQuest. Provider revocation could not be confirmed; check your Google account permissions.')
  })

  if (!cal.enabled) return (
    <section className="sq-google sq-google-read" aria-labelledby="sq-google-title">
      <h2 id="sq-google-title">Google Calendar</h2>
      <p className="sq-google-off">Not turned on for SideQuest yet.</p>
    </section>
  )

  return (
    <section className="sq-google sq-google-read" aria-labelledby="sq-google-title">
      <h2 id="sq-google-title">{cal.connected ? 'Google Calendar' : 'Your week from Google Calendar'}</h2>
      {!cal.connected && kept}
      {!cal.connected && !attempt && <p className="sq-google-plain">SideQuest reads when you’re busy and nothing else. Your events stay in Google.</p>}
      {note && <p className="sq-google-note" role="status">{note}</p>}

      {attempt && (
        <div className="sq-google-wait" role="group" aria-label="Google authorization">
          {attempt.opened
            ? <p className="sq-google-plain"><span className="sq-google-dot" aria-hidden="true" />Allow access in the Google tab. This page updates when you come back.</p>
            : <a className="sq-setup-google sq-google-consent" href={attempt.url} target="_blank" rel="noopener noreferrer"
                onClick={() => setAttempt({ ...attempt, opened: true })}><GoogleCalIcon />Continue with Google</a>}
          <div className="sq-google-row">
            {attempt.opened && <button type="button" className="sq-text-button" disabled={busy} onClick={() => run(() => checkConnection())}>I’ve allowed it</button>}
            <button type="button" className="sq-text-button sq-google-cancel" disabled={busy}
              onClick={() => { setAttempt(null); setNote(null) }}>Cancel</button>
          </div>
        </div>
      )}

      {!cal.connected && !attempt && <>
        {!importOnly && <label className="sq-google-check">
          <input type="checkbox" checked={withPlans} onChange={e => setWithPlans(e.target.checked)} />
          Also add my plans to Google
        </label>}
        {consent && consent.write === withPlans
          ? <a className="sq-setup-google sq-google-consent" href={consent.url} target="_blank" rel="noopener noreferrer"
              onClick={() => { setAttempt({ ...consent, opened: true }); setNote(null) }}><GoogleCalIcon />Connect Google Calendar</a>
          : <button type="button" className="sq-setup-google" disabled><GoogleCalIcon />Connect Google Calendar</button>}
        <p className="sq-google-after">{consentError ?? 'Google opens in a new tab. Allow it, then come back here.'}</p>
        {hasImportedBusy && <button type="button" className="sq-text-button" disabled={busy} onClick={disconnect}>
          Remove imported Google busy times
        </button>}
      </>}

      {cal.connected && !attempt && <>
        <p className="sq-google-plain sq-google-on"><span className="sq-google-tick" aria-hidden="true">✓</span>Connected. SideQuest reads busy times only.</p>
        <button type="button" className="sq-setup-google" disabled={busy} onClick={() => run(bringIn)}>
          <GoogleCalIcon />Bring in this week
        </button>
        {!importOnly && <label className="sq-google-check">
          <input type="checkbox" checked={cal.exportEnabled} disabled={busy}
            onChange={e => {
              const on = e.target.checked
              void run(async () => {
                const result = await client.setExport(on)
                if (result.authorizeUrl) {
                  setAttempt({ url: result.authorizeUrl, write: true, opened: false })
                  setNote(null)
                  return
                }
                setStatus({ ...status, calendar: { ...cal, exportEnabled: result.exportEnabled } })
              })
            }} />
          Add my plans to Google
        </label>}
        {!confirmLeave
          ? <button type="button" className="sq-text-button sq-google-leave" onClick={() => setConfirmLeave(true)}>Disconnect</button>
          : (
            <div className="sq-google-confirm" role="group" aria-label="Disconnect Google">
              <p className="sq-google-plain">Disconnect? Imported busy times leave SideQuest and Google access is revoked.</p>
              <div className="sq-google-row">
                <button type="button" className="sq-primary sq-google-leave-go" disabled={busy} onClick={disconnect}>Disconnect</button>
                <button type="button" className="sq-text-button" onClick={() => setConfirmLeave(false)}>Keep it</button>
              </div>
            </div>
          )}
      </>}
    </section>
  )
}
