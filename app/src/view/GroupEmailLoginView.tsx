import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SideQuestHeader, type SideQuestRoutes } from './DiscoverView'
import missionInk from './assets/mission-ink.webp'
import missionInkSmall from './assets/mission-ink-1000.webp'
import './group-login.css'

/** A code email takes a while; waiting a minute before resending keeps students under the sender's hourly limit. */
const RESEND_WAIT_SECONDS = 60

export type GroupEmailLoginProps = {
  routes: SideQuestRoutes
  busy: boolean
  error: string | null
  message: string | null
  /** The server's own note after a request. The screen states the next step itself. */
  /** Accounts on: signing in keeps your plans, ideas and busy time, so the words say that. */
  accounts?: boolean
  requestCode: (email: string) => Promise<boolean>
  verifyCode: (email: string, code: string) => Promise<boolean>
  onSuccess: () => void
}

export function GroupEmailLoginView({
  routes, busy, error, requestCode, verifyCode, onSuccess, accounts = false,
}: GroupEmailLoginProps) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  // email: ask for the email. code: the email is on its way, type the code it holds.
  const [step, setStep] = useState<'email' | 'code'>('email')
  // Seconds until another email may be asked for, so a second click can't use up the hourly limit.
  const [wait, setWait] = useState(0)
  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait(seconds => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])
  // The code box takes the cursor as soon as it can be typed in, so the keyboard is already up.
  const codeBox = useRef<HTMLInputElement>(null)
  useEffect(() => { if (step === 'code' && !busy) codeBox.current?.focus() }, [step, busy])
  const send = async () => {
    if (await requestCode(email)) {
      setStep('code')
      setWait(RESEND_WAIT_SECONDS)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (step === 'email') {
      await send()
    } else {
      if (await verifyCode(email, code)) {
        setCode('')
        onSuccess()
      }
    }
  }

  return (
    <div className="sq-discover-page sq-group-login-page">
      <SideQuestHeader routes={routes} active="login" />
      <main id="content" className="sq-main sq-login-main">
        <form className="sq-login-form" aria-labelledby="sq-login-heading" onSubmit={event => { void submit(event) }}>
          <h1 id="sq-login-heading">{step === 'email' ? 'Sign in' : 'Check your email'}</h1>
          {step === 'email'
            ? <p className="sq-login-why">{accounts ? 'Keep your plans on every phone and laptop.' : 'Plan with your groups.'}</p>
            : <p className="sq-login-why sq-login-sent">We sent a 6-digit code to <strong>{email}</strong>.</p>}
          {error && <p role="alert" className="sq-login-error">{error}</p>}
          {step === 'email' ? <>
            <label htmlFor="sq-login-email">SCU email</label>
            <input id="sq-login-email" type="email" required autoComplete="email" inputMode="email"
              value={email} maxLength={254} disabled={busy}
              placeholder="you@scu.edu" onChange={event => setEmail(event.target.value)} />
          </> : <>
            <label htmlFor="sq-login-code">Code</label>
            <input id="sq-login-code" type="text" inputMode="numeric" autoComplete="one-time-code"
              required pattern="[0-9]{6,8}" minLength={6} maxLength={8} ref={codeBox}
              value={code} disabled={busy} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
          </>}
          <button type="submit" disabled={busy}>
            {busy ? 'Checking…' : step === 'email' ? 'Email me a code' : 'Sign in'}
          </button>
          {step === 'code' && <div className="sq-login-alternatives">
            <button type="button" disabled={busy} onClick={() => { setStep('email'); setCode('') }}>
              Use another email
            </button>
            <button type="button" disabled={busy || wait > 0} onClick={() => { void send() }}>
              {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
            </button>
          </div>}
          {step === 'email' && <p className="sq-login-foot">You stay signed in until you close this tab.</p>}
          {step === 'email' && routes.discover && <a className="sq-login-skip" href={routes.discover}>Not now</a>}
        </form>
        <img className="sq-login-mission" src={missionInk} srcSet={`${missionInkSmall} 1000w, ${missionInk} 2000w`} sizes="(min-width: 761px) 1040px, 100vw"
          width={2000} height={1000} alt="" decoding="async" />
      </main>
      <footer className="sq-footer"><span>SideQuest</span><span>Santa Clara · California</span></footer>
    </div>
  )
}
