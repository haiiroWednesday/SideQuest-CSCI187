// CONTROLLER: the email you signed in with, for the account panel. Held in this tab's memory only,
// like the session itself. It is gone when the tab closes or you sign out.
let email: string | null = null
const listeners = new Set<() => void>()
export function signedInEmail(): string | null { return email }
export function setSignedInEmail(next: string | null): void {
  const clean = next?.trim().toLowerCase() || null
  if (clean === email) return
  email = clean
  listeners.forEach(tell => tell())
}
export function onSignedInEmail(tell: () => void): () => void { listeners.add(tell); return () => { listeners.delete(tell) } }
