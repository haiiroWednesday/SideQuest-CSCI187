// VIEW: your picture in the header, and the panel it opens. Everything about your account is in this
// one place: your picture, signing in and out, busy times, Google Calendar and groups.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FIGURE_IDS, onPicture, readPicture, savePicture, type ProfilePicture } from '../controller/profilePicture'
import { onSignedInEmail, setSignedInEmail, signedInEmail } from '../controller/accountName'
import { Avatar, FIGURES } from './Avatars'
import { Icon } from './Icon'
import { StarField, type Star } from './StarField'
import { useAccountOffers } from './accountContext'
import type { SideQuestRoutes } from './DiscoverView'
import './account.css'

const PANEL_STARS: readonly Star[] = [
  { x: 12, y: 22, size: 15, kind: 'fill', color: '#e3a72f', seed: 301, twinkle: 1 },
  { x: 86, y: 64, size: 11, kind: 'pen', color: '#f0cf7a', seed: 302 },
  { x: 74, y: 16, size: 7, kind: 'dot', color: '#fffaf2', seed: 303 },
  { x: 22, y: 78, size: 8, kind: 'glint', color: '#c7768a', seed: 304, twinkle: 2 },
  { x: 92, y: 30, size: 6, kind: 'dot', color: '#f0cf7a', seed: 305 },
]

function useStore<T>(read: () => T, listen: (tell: () => void) => () => void): T {
  const [value, setValue] = useState(read)
  useEffect(() => listen(() => setValue(read())), [read, listen])
  return value
}

/** A square 192px JPEG of the middle of the chosen image: small enough to keep on the device. */
async function shrink(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height), canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('no canvas')
  pen.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 192, 192)
  return canvas.toDataURL('image/jpeg', 0.82)
}

/** The account button. `tab` puts it in the phone bar as a fifth place when Groups is off, so Post stays centred
 *  between two places on each side. */
export function AccountButton({ routes, tab = false }: { routes: SideQuestRoutes; tab?: boolean }) {
  const picture = useStore(readPicture, onPicture)
  const email = useStore(signedInEmail, onSignedInEmail)
  const signedIn = Boolean(routes.onSignOut)
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); button.current?.focus() }
  return (
    <>
      <button ref={button} type="button" className={tab ? 'sq-tab sq-tab-you' : 'sq-acct-btn'} aria-haspopup="dialog" aria-expanded={open}
        aria-label={signedIn && email ? `Account, signed in as ${email}` : 'Account'} onClick={() => setOpen(true)}>
        {tab ? <><i className="sq-ic" aria-hidden="true"><Avatar picture={picture} size={30} /></i><span aria-hidden="true">Account</span></>
          : <Avatar picture={picture} size={42} />}
      </button>
      {open && createPortal(<AccountPanel routes={routes} picture={picture} email={signedIn ? email : null} signedIn={signedIn} onClose={close} />, document.body)}
    </>
  )
}

function AccountPanel({ routes, picture, email, signedIn, onClose }: { routes: SideQuestRoutes; picture: ProfilePicture; email: string | null; signedIn: boolean; onClose: () => void }) {
  const { googleConnect, googleConnected } = useAccountOffers()
  const panel = useRef<HTMLElement>(null)
  // The Google row says what is true now: the server's status is asked each time the panel opens.
  const [google, setGoogle] = useState<boolean | null>(null)
  useEffect(() => {
    if (!googleConnected) return
    let live = true
    googleConnected().then(on => { if (live) setGoogle(on) }, () => { if (live) setGoogle(null) })
    return () => { live = false }
  }, [googleConnected])
  const [picking, setPicking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const el = panel.current
    if (!el) return
    el.querySelector<HTMLElement>('.sq-acct-close')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key !== 'Tab') return
      const stops = [...el.querySelectorAll<HTMLElement>('button, a[href], input')].filter(x => x.offsetParent !== null)
      const first = stops[0], last = stops[stops.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const choosePhoto = async (file: File | undefined) => {
    if (!file) return
    setProblem(null)
    try { if (!savePicture({ photo: await shrink(file) })) throw new Error('refused') }
    catch { setProblem('That file could not be used. Choose a JPEG or PNG image.') }
  }
  const signOut = () => { routes.onSignOut?.(); setSignedInEmail(null); onClose() }

  return (
    <div className="sq-acct-layer">
      <button type="button" className="sq-acct-scrim" aria-label="Close account" tabIndex={-1} onClick={onClose} />
      <div className="sq-acct-wrap">
        <aside ref={panel} className="sq-acct" role="dialog" aria-modal="true" aria-labelledby="sq-acct-title">
          <div className="sq-acct-top">
            <StarField className="sq-acct-stars" stars={PANEL_STARS} />
            <button type="button" className="sq-acct-close" aria-label="Close account" onClick={onClose}>×</button>
            <Avatar picture={picture} size={92} alive />
            <h2 id="sq-acct-title" className={email ? 'sq-acct-email' : undefined}>{email ?? 'Account'}</h2>
            <button type="button" className="sq-acct-change" aria-expanded={picking} aria-controls="sq-acct-pick" onClick={() => setPicking(on => !on)}>Change picture</button>
          </div>
          {picking && (
            <div id="sq-acct-pick" className="sq-acct-pick">
              <div role="radiogroup" aria-label="Profile picture" className="sq-acct-figures">
                {FIGURE_IDS.map(id => {
                  const on = 'figure' in picture && picture.figure === id
                  return (
                    <button key={id} type="button" role="radio" aria-checked={on} aria-label={FIGURES[id].name} onClick={() => { setProblem(null); savePicture({ figure: id }) }}>
                      <Avatar picture={{ figure: id }} size={58} />
                    </button>
                  )
                })}
              </div>
              <label className="sq-acct-upload">
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sq-visually-hidden" onChange={e => { void choosePhoto(e.target.files?.[0]); e.target.value = '' }} />
                <span aria-hidden="true">+</span> Upload a photo
              </label>
              {problem ? <p className="sq-acct-note sq-acct-problem" role="alert">{problem}</p> : <p className="sq-acct-note">Saved on this device.</p>}
            </div>
          )}
          <nav className="sq-acct-rows" aria-label="Account">
            {!signedIn && routes.login && (
              <a className="sq-acct-signin" href={routes.login} onClick={onClose}>Sign in</a>
            )}
            {routes.schedule && (
              <a className="sq-acct-row" href={routes.schedule} onClick={onClose}><i aria-hidden="true"><Icon name="schedule" /></i><span>Busy times</span><b aria-hidden="true">→</b></a>
            )}
            {googleConnect && (
              <button type="button" className="sq-acct-row" onClick={() => { onClose(); googleConnect() }}><i aria-hidden="true" className="sq-acct-g">G</i><span>Google Calendar<small>{google ? <><span aria-hidden="true">✓ </span>Connected</> : 'Bring in busy time'}</small></span><b aria-hidden="true">→</b></button>
            )}
            {routes.groups && (
              <a className="sq-acct-row" href={routes.groups} onClick={onClose}><i aria-hidden="true"><Icon name="groups" /></i><span>Groups</span><b aria-hidden="true">→</b></a>
            )}
          </nav>
          {signedIn && (
            <div className="sq-acct-end">
              <button type="button" className="sq-acct-out" onClick={signOut}>Sign out</button>
              <p className="sq-acct-note">You'll be signed out when you close this tab.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
