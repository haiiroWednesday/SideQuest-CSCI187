import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AuthenticatedApp } from './view/AuthenticatedApp'
import { connectServerEventCatalog } from './controller/postEvent'
import { takeSignInLink } from './controller/signInLink'
import { googleReturnMessage } from './controller/googleClient'
import './style.css'
import { registerInstallableApp } from './controller/installApp'

// First thing: a sign-in link's token leaves the address bar and history before anything else runs.
const link = takeSignInLink()

const root = document.getElementById('root')
if (!root) throw new Error('Root element missing')

// SIDEQUEST_PUBLIC_QUIET=true builds the designed look on real data. It changes the look only.
const QUIET = import.meta.env.SIDEQUEST_PUBLIC_QUIET === 'true'

// The signed-in Google consent tab deliberately has no SideQuest session. Do not boot
// another app instance or treat the callback hash as authenticated evidence.
// A guest read (#google/read…) comes back to the tab it started from, so the app boots and brings the week in.
if (!link && !window.location.hash.startsWith('#google/read') && googleReturnMessage(window.location.hash) !== null) {
  // Opened from a plain link, so the browser will not let this page close itself. The original tab
  // checks the server when it gets focus again, so all this page needs to say is where to go.
  const said = googleReturnMessage(window.location.hash)
  const sentBack = window.location.hash === '#google/connected'
  createRoot(root).render(
    <main className="sq-google sq-google-return" aria-labelledby="sq-google-return-title">
      <h1 id="sq-google-return-title">Return to SideQuest</h1>
      <p>{sentBack ? 'Google sent you back.' : said}</p>
      <p>{sentBack
        ? 'Close this tab and go back to your SideQuest tab. Your busy times come in there by themselves.'
        : 'Close this tab and go back to your SideQuest tab to try again.'}</p>
      <p className="sq-google-return-lost">Closed that tab already? <a href="/#schedule">Open SideQuest</a> and sign in again.</p>
    </main>,
  )
} else {
  if (import.meta.env.PROD) registerInstallableApp()
  // Keep a visible connection state until the catalog configuration resolves.
  root.textContent = 'Connecting to the event catalog…'
  root.setAttribute('aria-busy', 'true')
  void (async () => {
    if (QUIET) {
      const [{ applyLook }, { readLook }] = await Promise.all([
        import('./view/look/LookPanel'), import('./controller/lookPreferences'), import('./view/look/fonts'),
      ])
      // The chosen look, never a saved experiment from the review's Look panel.
      applyLook(readLook(null))
      document.documentElement.dataset.quiet = '1'
    }
    const catalog = await connectServerEventCatalog()
    root.setAttribute('aria-busy', 'false')
    createRoot(root).render(<StrictMode><AuthenticatedApp catalog={catalog} quiet={QUIET} link={link} /></StrictMode>)
  })()
}
