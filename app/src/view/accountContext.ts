// VIEW: what the account panel can offer beyond the routes. Set once by App, read by the header on every page.
import { createContext, useContext } from 'react'
export type AccountOffers = {
  /** Starts connecting Google Calendar, or opens the Google panel when it is already connected. Left out until the app can finish it. */
  googleConnect?: () => void
  /** Asks the server whether this account's Google Calendar is connected (Dec 5: the row said "Bring in" while connected). */
  googleConnected?: () => Promise<boolean>
}
export const AccountContext = createContext<AccountOffers>({})
export const useAccountOffers = () => useContext(AccountContext)
