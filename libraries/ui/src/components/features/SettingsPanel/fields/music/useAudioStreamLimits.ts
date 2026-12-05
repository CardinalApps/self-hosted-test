import { useEffect } from 'react'
import { MAX_CONCURRENT_AUDIO_STREAMS as MAX_PLAYERS } from '@cardinalapps/app-settings/src/music/max_concurrent_audio_streams'
import { MAX_CONCURRENT_PLAYING_AUDIO_STREAMS as MAX_PLAYING } from '@cardinalapps/app-settings/src/music/max_concurrent_playing_audio_streams'

import { useAppDispatch } from '../../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../../hooks/useAppSelector'
import { settingsActions, settingsSelectors } from '../../../../../store/slices/settings'
import { audioActions, audioSelectors } from '../../../../../store/slices/music'
import type { Player } from '../../../../../store/slices/music'

const useLimits = () => {
  const {
    [MAX_PLAYERS]: maxPlayers,
    [MAX_PLAYING]: maxPlaying,
  } = useAppSelector(settingsSelectors.current)

  return { maxPlayers: maxPlayers as number, maxPlaying: maxPlaying as number }
}

const oldestFirst = (players: Record<string, Player>) => Object.values(players).sort((a, b) => a?.initializedAt <= b?.initializedAt ? -1 : 1)

/**
 * While the "Max players" setting is shown: the playing limit never exceeds it, and lowering it
 * stops the oldest players straight away.
 */
export const useMaxPlayersLimit = () => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(audioSelectors.players)
  const { maxPlayers, maxPlaying } = useLimits()

  useEffect(() => {
    if (maxPlayers < maxPlaying) {
      dispatch(settingsActions.set({
        key: MAX_PLAYING,
        value: maxPlayers,
      }))
    }
  }, [maxPlayers])

  useEffect(() => {
    const inOrderOfOldest = oldestFirst(players)

    if (maxPlayers < inOrderOfOldest.length) {
      const numToTrim = inOrderOfOldest.length - maxPlayers
      for (let i = 0; i < numToTrim; i++) {
        dispatch(audioActions.stop(inOrderOfOldest[i].id))
      }
    }
  }, [maxPlayers])
}

/**
 * While the "Max playing at once" setting is shown: lowering it pauses the oldest players straight
 * away.
 */
export const useMaxPlayingLimit = () => {
  const dispatch = useAppDispatch()
  const players = useAppSelector(audioSelectors.players)
  const { maxPlaying } = useLimits()

  useEffect(() => {
    const inOrderOfOldest = oldestFirst(players)

    if (maxPlaying < inOrderOfOldest.length) {
      const numToPause = inOrderOfOldest.length - maxPlaying
      for (let i = 0; i < numToPause; i++) {
        dispatch(audioActions.pause(inOrderOfOldest[i].id))
      }
    }
  }, [maxPlaying])
}

// Both limits' side effects, for a view that shows the two settings together.
const useAudioStreamLimits = () => {
  useMaxPlayersLimit()
  useMaxPlayingLimit()
}

export default useAudioStreamLimits
