import { useEffect } from 'react'

import { useAppSelector } from '../../../../hooks/useAppSelector'
import { getHowl } from '../../../../hooks/useHowler'
import { audioSelectors } from '../../../../store/slices/music'
import { PLAYBACK_STATE } from '../../../../store/slices/music/constants'

/**
 * Puts a player's stored rate and volume on its Howl. The engine makes a fresh Howl for every
 * track and leaves both at their defaults, so whatever shows the player keeps them in step; doing
 * it here rather than in the engine lands the rate while the next track is still loading. The
 * state is a dependency so a Howl that replaces another without a track change (a token or origin
 * rebuild) is caught when it starts playing.
 */
export const usePlayerAudioParams = (playerId?: string): void => {
  const player = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId] : undefined))
  const howl = playerId ? getHowl(playerId) : undefined
  const rate = player?.rate ?? 1
  const volume = player?.volume ?? 1
  const live = player?.state === PLAYBACK_STATE.PLAYING

  useEffect(() => {
    howl?.rate(rate)
  }, [howl, player?.trackId, rate, live])

  useEffect(() => {
    howl?.volume(volume)
  }, [howl, player?.trackId, volume, live])
}
