import { useMemo } from 'react'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { getHowl } from '../../../../hooks/useHowler'
import { audioActions, audioSelectors } from '../../../../store/slices/music'
import play from '../../../../store/slices/music/thunks/play'
import next from '../../../../store/slices/music/thunks/next'
import previous from '../../../../store/slices/music/thunks/previous'

export type PlayerTransport = {
  play: () => void,
  pause: () => void,
  previous: () => Promise<void>,
  next: () => void,
  stop: () => void,
  seek: (seconds: number) => void,
}

/**
 * What a player's transport does. Play resumes the player's track as the legacy player did (by
 * track, not by player). Previous restarts the track when more than eight seconds in, which the
 * thunk decides and the Howl carries out.
 */
export const usePlayerTransport = (playerId?: string): PlayerTransport => {
  const dispatch = useAppDispatch()
  const trackId = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId]?.trackId : undefined))

  return useMemo(() => ({
    play: () => {
      if (trackId) {
        dispatch(play({ trackIds: [trackId] }))
      }
    },
    pause: () => {
      if (playerId) {
        dispatch(audioActions.pause(playerId))
      }
    },
    previous: async () => {
      if (!playerId) {
        return
      }
      const howl = getHowl(playerId)
      const seek = typeof howl?.seek() === 'number' ? (howl.seek() as number) : 0
      const result = await dispatch(previous({ playerId, seek }))
      if (result.payload && 'resetSeek' in result.payload && result.payload.resetSeek) {
        getHowl(playerId)?.seek(0)
      }
    },
    next: () => {
      if (playerId) {
        dispatch(next({ playerId }))
      }
    },
    stop: () => {
      if (playerId) {
        dispatch(audioActions.stop(playerId))
      }
    },
    seek: (seconds: number) => {
      if (playerId) {
        getHowl(playerId)?.seek(seconds)
      }
    },
  }), [dispatch, playerId, trackId])
}
