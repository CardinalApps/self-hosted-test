import { useCallback, useSyncExternalStore } from 'react'

import { getEngine } from './registry'

const noopUnsubscribe = () => {}

/* The live position of a player, straight from its element, without a trip through the store. The
   engine exists by the time this subscribes: the view showing the player creates it while laying out. */
export const useVideoPosition = (playerId: string | null): number => {
  const subscribe = useCallback(
    (listener: () => void) => (getEngine(playerId ?? '')?.subscribePosition(listener) ?? noopUnsubscribe),
    [playerId],
  )
  const getSnapshot = useCallback(() => (getEngine(playerId ?? '')?.getPositionSnapshot() ?? 0), [playerId])

  return useSyncExternalStore(subscribe, getSnapshot, () => 0)
}

export const useVideoBufferedEnd = (playerId: string | null): number => {
  const subscribe = useCallback(
    (listener: () => void) => (getEngine(playerId ?? '')?.subscribeBuffered(listener) ?? noopUnsubscribe),
    [playerId],
  )
  const getSnapshot = useCallback(() => (getEngine(playerId ?? '')?.getBufferedSnapshot() ?? 0), [playerId])

  return useSyncExternalStore(subscribe, getSnapshot, () => 0)
}
