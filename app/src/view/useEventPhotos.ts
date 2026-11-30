// VIEW: re-draw when the live event photos arrive or change.
import { useSyncExternalStore } from 'react'
import { eventPhotosVersion, subscribeEventPhotos } from '../controller/eventPhotos'

export function useEventPhotos(): number {
  return useSyncExternalStore(subscribeEventPhotos, eventPhotosVersion, eventPhotosVersion)
}
