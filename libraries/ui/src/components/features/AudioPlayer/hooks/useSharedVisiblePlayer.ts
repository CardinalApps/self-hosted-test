import { useEffect, useSyncExternalStore } from 'react'

import { useAppSelector } from '../../../../hooks/useAppSelector'
import { audioSelectors } from '../../../../store/slices/music'
import { mediaServerUserSelectors } from '../../../../store/slices/mediaServerUser'
import type { Player } from '../../../../store/slices/music'

/*
  `useVisiblePlayer`'s rule (the newest player when one is added; the newest playing one whenever
  what plays changes) held once for the whole app instead of once per view, so the player bar, the
  playback sidebar and a page's queue verbs agree on which player is shown, and a switch made in
  one shows in all. Each change is applied once, by whichever view sees it first, so a view
  mounting later does not undo a switch. Signing out or switching user starts it over.
*/
const UNSEEN = Symbol('unseen')

const shared = {
  visible: undefined as string | undefined,
  seenIds: null as string | null,
  seenPlaying: null as string | null,
  seenUser: UNSEEN as string | undefined | typeof UNSEEN,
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

export const resetSharedVisiblePlayer = () => {
  shared.seenIds = null
  shared.seenPlaying = null
  shared.seenUser = UNSEEN
  setVisible(undefined)
}

const newestBy = (players: Player[], key: 'initializedAt' | 'currentPlaybackStartedAt') => (
  [...players].sort((a, b) => (a?.[key] >= b?.[key] ? -1 : 1))[0]
)

export const useSharedVisiblePlayer = (): [string | undefined, (playerId: string) => void] => {
  const players = useAppSelector(audioSelectors.players)
  const playerIds = useAppSelector(audioSelectors.playerIds)
  const playing = useAppSelector(audioSelectors.playing)
  const playingIds = useAppSelector(audioSelectors.playingIds)
  const userId = useAppSelector(mediaServerUserSelectors.current)?.userId
  const visible = useSyncExternalStore(subscribe, read, read)

  useEffect(() => {
    if (shared.seenUser === userId) {
      return
    }
    resetSharedVisiblePlayer()
    shared.seenUser = userId
  }, [userId])

  useEffect(() => {
    if (shared.seenIds === playerIds) {
      return
    }
    shared.seenIds = playerIds
    setVisible(newestBy(Object.values(players), 'initializedAt')?.id)
  }, [playerIds, userId])

  useEffect(() => {
    if (shared.seenPlaying === playingIds) {
      return
    }
    shared.seenPlaying = playingIds
    const newest = newestBy(playing as Player[], 'currentPlaybackStartedAt')
    if (newest) {
      setVisible(newest.id)
    }
  }, [playingIds, userId])

  return [visible && players[visible] ? visible : undefined, setVisible]
}
