import { setSignedInEmail } from '../controller/accountName'
import { RoseBird } from './RoseBird'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SideQuestHeader, type SideQuestRoutes } from './DiscoverView'
import { LOGIN_STARS, StarField } from './StarField'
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
  /** The student reached sign-in while trying to post an event. */
  posting?: boolean
  requestCode: (email: string) => Promise<boolean>
  verifyCode: (email: string, code: string) => Promise<boolean>
  onSuccess: () => void
}

export function GroupEmailLoginView({
  routes, busy, error, message, requestCode, verifyCode, onSuccess, accounts = false, posting = false,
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
        setSignedInEmail(email)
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
          {step === 'email' && <RoseBird act="hover" />}
          <h1 id="sq-login-heading">{step === 'email' ? 'Sign in' : 'Enter verification code'}</h1>
          {step === 'email'
            ? <p className="sq-login-why">{posting ? 'Sign in with your SCU email to post an event.' : accounts ? 'Keep your busy time and plans with your account.' : 'Sign in to plan with your groups.'}</p>
            : <p className="sq-login-why sq-login-sent">We sent a 6-digit code to <strong>{email}</strong>.</p>}
          {error && <p role="alert" className="sq-login-error">{error}</p>}
          {message && step === 'email' && !error && <p role="status" className="sq-login-sent">{message}</p>}
          {step === 'email' ? <>
            <label htmlFor="sq-login-email">SCU email address</label>
            <input id="sq-login-email" type="email" required autoComplete="email" inputMode="email"
              value={email} maxLength={254} disabled={busy}
              placeholder="name@scu.edu" onChange={event => setEmail(event.target.value)} />
          </> : <>
            <label htmlFor="sq-login-code">Verification code</label>
            <input id="sq-login-code" type="text" inputMode="numeric" autoComplete="one-time-code"
              required pattern="[0-9]{6,8}" minLength={6} maxLength={8} ref={codeBox}
              value={code} disabled={busy} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
          </>}
          <button type="submit" disabled={busy}>
            {busy ? 'Please wait…' : step === 'email' ? 'Send code' : 'Verify'}
          </button>
          {step === 'code' && <div className="sq-login-alternatives">
            <button type="button" disabled={busy} onClick={() => { setStep('email'); setCode('') }}>
              Change email
            </button>
            <button type="button" disabled={busy || wait > 0} onClick={() => { void send() }}>
              {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
            </button>
          </div>}
          {step === 'email' && <p className="sq-login-foot">You’ll be signed out when you close this tab.</p>}
          {step === 'email' && routes.discover && <a className="sq-login-skip" href={routes.discover}>Not now</a>}
        </form>
        {/* The Mission at dusk: a wash of sky, a few stars, and pen drawing inked in a gradient. Decoration only. */}
        <div className="sq-login-scene" aria-hidden="true">
          <span className="sq-login-sky" />
          <StarField className="sq-login-stars" stars={LOGIN_STARS} />
          {/* The drawing fades in from the top and thins out toward both edges. */}
          <span className="sq-login-fade"><span className="sq-login-mission" /></span>
        </div>
      </main>
      <footer className="sq-footer"><span>SideQuest</span><span>Santa Clara · California</span></footer>
    </div>
  )
}
