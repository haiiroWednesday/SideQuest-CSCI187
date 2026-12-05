// The "When are you busy?" setup shows whenever the week has no busy time (Dec 5, was once per device).
// "Not now" puts it off for this tab only, and only for whoever said it: signing in is a new person, so an
// account with an empty week is asked again. Kept in sessionStorage, so a reload keeps the answer and a new tab
// asks again. The Nov 28 key that hid it on a device for good is ignored.
const PREFIX = 'sidequest.setup.later.v2:'

/** `who` is the signed-in account's ID, or 'device' when signed out. */
export function setupPutOff(who: string): boolean {
  try { return sessionStorage.getItem(PREFIX + who) === '1' } catch { return false }
}
export function putOffSetup(who: string): void {
  try { sessionStorage.setItem(PREFIX + who, '1') } catch { /* no storage: it asks again on the next render */ }
}
