// VIEW hook: re-render when the list of this account's own events changes (controller/ownEvents).
import { useSyncExternalStore } from 'react'
import { ownedEventsVersion, subscribeOwnedEvents } from '../controller/ownEvents'

export function useOwnedEvents(): number {
  return useSyncExternalStore(subscribeOwnedEvents, ownedEventsVersion, ownedEventsVersion)
}
