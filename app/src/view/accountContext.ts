// VIEW: what the account panel can offer beyond the routes. Set once by App, read by the header on every page.
import { createContext, useContext } from 'react'
export type AccountOffers = { /** Starts connecting Google Calendar. Left out until the app can finish it. */ googleConnect?: () => void }
export const AccountContext = createContext<AccountOffers>({})
export const useAccountOffers = () => useContext(AccountContext)
