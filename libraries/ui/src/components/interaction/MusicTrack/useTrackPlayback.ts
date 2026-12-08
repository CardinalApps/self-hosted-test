import type { MouseEvent } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { audioActions, audioSelectors } from '../../../store/slices/music'
import type { Player } from '../../../store/slices/music'
import play from '../../../store/slices/music/thunks/play'

export type TrackPlaybackScope = 'track' | 'release'

export type TrackPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused'

export type TrackPlaybackOptions = {
  // Every track the control stands for, in queue order. Defaults to `idToPlay` alone.
  ids?: string[],
  // The track a press plays first; the rest of `ids` queue after it.
  idToPlay?: string,
  /*
    'track': the status and pause follow `idToPlay` alone, and `ids` only feeds the queue.
    'release': any track in `ids` counts, as on a release's cover.
  */
  scope?: TrackPlaybackScope,
  // Replaces the default play (a new queue of `ids`), e.g. a jump within the current queue. Pause is unaffected.
  onPlayClick?: () => void,
}

/**
 * The playback state and actions of a track row or a release cover, as MusicPlaybackButton and
 * MusicTrack derive them: which players hold this track (or release), and play, pause and the
 * double-click-to-play rule.
 */
export const useTrackPlayback = ({ ids, idToPlay, scope = 'track', onPlayClick }: TrackPlaybackOptions) => {
  const dispatch = useAppDispatch()
  const playing = useSelector(audioSelectors.playing) as Player[]
  const loading = useSelector(audioSelectors.loading) as Player[]
  const paused = useSelector(audioSelectors.paused) as Player[]

  const queueIds = ids?.length ? ids : [idToPlay].filter((id): id is string => !!id)
  const first = idToPlay ?? queueIds[0]
  const matchIds = scope === 'release' ? queueIds : [first]
  const holds = (player: Player) => matchIds.includes(player.trackId)

  const isPlaying = playing.some(holds)
  const isLoading = loading.some(holds)
  const isPaused = paused.some(holds)

  let status: TrackPlaybackStatus = 'idle'
  if (isLoading) {
    status = 'loading'
  } else if (isPlaying) {
    status = 'playing'
  } else if (isPaused) {
    status = 'paused'
  }

  const orderedIds = () => [first, ...queueIds.filter((id) => id !== first)].filter((id): id is string => !!id)

  const start = () => {
    if (onPlayClick) {
      onPlayClick()
      return
    }
    const trackIds = orderedIds()
    if (trackIds.length) {
      dispatch(play({ trackIds }))
    }
  }

  const pause = () => {
    playing.forEach((player) => {
      if (holds(player)) {
        dispatch(audioActions.pause(player.id))
      }
    })
  }

  const toggle = () => {
    if (isPlaying) {
      pause()
    } else {
      start()
    }
  }

  /*
    A double-click on the row plays it with the same queue, but only while nothing at all is
    playing, and never when the click landed on a button. It ignores `onPlayClick`, as legacy does.
  */
  const onDoubleClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (
      !playing.length
      && !target.closest('button')
      && !target.closest('.music-playback-button')
    ) {
      const trackIds = orderedIds()
      if (trackIds.length) {
        dispatch(play({ trackIds }))
      }
    }
  }

  return { status, isPlaying, isPaused, isLoading, play: start, pause, toggle, onDoubleClick }
}

export type TrackPlayback = ReturnType<typeof useTrackPlayback>
