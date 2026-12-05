import { useEffect, useSyncExternalStore } from 'react'

import { useAppSelector } from '../../../../hooks/useAppSelector'
import { audioSelectors } from '../../../../store/slices/music'
import type { Player } from '../../../../store/slices/music'

/*
  `useVisiblePlayer`'s rule (the newest player when one is added; the newest playing one whenever
  what plays changes) held once for the whole app instead of once per view, so the player bar, the
  playback sidebar and a page's queue verbs agree on which player is shown, and a switch made in
  one shows in all. Each change is applied once, by whichever view sees it first, so a view
  mounting later does not undo a switch.
*/
const shared = {
  visible: undefined as string | undefined,
  seenIds: null as string | null,
  seenPlaying: null as string | null,
  listeners: new Set<() => void>(),
}

const setVisible = (playerId: string | undefined) => {
  if (shared.visible !== playerId) {
    shared.visible = playerId
    shared.listeners.forEach((listener) => listener())
  }
}

const subscribe = (listener: () => void) => {
  shared.listeners.add(listener)

  return () => {
    shared.listeners.delete(listener)
  }
}

const read = () => shared.visible

const newestBy = (players: Player[], key: 'initializedAt' | 'currentPlaybackStartedAt') => (
  [...players].sort((a, b) => (a?.[key] >= b?.[key] ? -1 : 1))[0]
)

export const useSharedVisiblePlayer = (): [string | undefined, (playerId: string) => void] => {
  const players = useAppSelector(audioSelectors.players)
  const playerIds = useAppSelector(audioSelectors.playerIds)
  const playing = useAppSelector(audioSelectors.playing)
  const playingIds = useAppSelector(audioSelectors.playingIds)
  const visible = useSyncExternalStore(subscribe, read, read)

  useEffect(() => {
    if (shared.seenIds === playerIds) {
      return
    }
    shared.seenIds = playerIds
    setVisible(newestBy(Object.values(players), 'initializedAt')?.id)
  }, [playerIds])

  useEffect(() => {
    if (shared.seenPlaying === playingIds) {
      return
    }
    shared.seenPlaying = playingIds
    const newest = newestBy(playing as Player[], 'currentPlaybackStartedAt')
    if (newest) {
      setVisible(newest.id)
    }
  }, [playingIds])

  return [visible && players[visible] ? visible : undefined, setVisible]
}
