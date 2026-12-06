// The "When are you busy?" setup shows whenever the week has no busy time (Dec 5, was once per device).
// "Not now" puts it off until the page loads again, and only for whoever said it: a reload, or signing in as
// a new person, asks again while the week is still empty (Cyn, Dec 5: it should keep reminding her).
// The sessionStorage mark is read but never written by the app: tests and design-review set it to start past setup.
const PREFIX = 'sidequest.setup.later.v2:'
const later = new Set<string>()

/** `who` is the signed-in account's ID, or 'device' when signed out. */
export function setupPutOff(who: string): boolean {
  if (later.has(who)) return true
  try { return sessionStorage.getItem(PREFIX + who) === '1' } catch { return false }
}
export function putOffSetup(who: string): void {
  later.add(who)
}
