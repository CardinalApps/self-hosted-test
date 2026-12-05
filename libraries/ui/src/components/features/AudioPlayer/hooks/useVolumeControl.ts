import { useState } from 'react'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { getHowl } from '../../../../hooks/useHowler'
import { audioActions, audioSelectors } from '../../../../store/slices/music'

export type VolumeLevel = 'off' | 'low' | 'high'

export type VolumeControl = {
  // 0..1: the drag's value while dragging, else the stored one.
  volume: number,
  level: VolumeLevel,
  // Every move of a drag: straight onto the Howl, not the store.
  change: (volume: number) => void,
  // The drag lets go: into the store.
  commit: (volume: number) => void,
  toggleMute: () => void,
}

export const volumeLevel = (volume: number): VolumeLevel => {
  if (volume <= 0) {
    return 'off'
  }

  return volume < 0.5 ? 'low' : 'high'
}

/**
 * A player's volume as the legacy control bar handled it: a drag sets the Howl live and only its
 * release writes the store, so a drag doesn't thrash the cached store.
 */
export const useVolumeControl = (playerId?: string): VolumeControl => {
  const dispatch = useAppDispatch()
  const stored = useAppSelector((state) => (playerId ? audioSelectors.players(state)?.[playerId]?.volume : undefined)) ?? 1
  const [dragging, setDragging] = useState<number | null>(null)
  const volume = dragging ?? stored

  return {
    volume,
    level: volumeLevel(volume),
    change: (value) => {
      if (!playerId) {
        return
      }
      getHowl(playerId)?.volume(value)
      setDragging(value)
    },
    commit: (value) => {
      if (!playerId) {
        return
      }
      dispatch(audioActions.setVolume({ playerId, volume: value }))
      setDragging(null)
    },
    toggleMute: () => {
      if (playerId) {
        dispatch(audioActions.toggleMute(playerId))
      }
    },
  }
}
